/**
 * An entity as the hub has it, turned into a tile: its kind, its state in words, and whether it may be worked from a
 * screen nobody has signed in to. Pure.
 *
 * What may be worked: lights and scenes, as with the switch on the wall; a plug, a fan or a helper only when the owner
 * says so, since anything can hang on one. A lock, a door, a cover or a heater never, whatever the file says.
 */

import { type Infer, nullable, num, obj, optional, orElse, str } from "@dashi/shape";
import type { Shown } from "./config.ts";
import type { HomeKind, HomeTile } from "./protocol.ts";

const reading = optional(orElse(nullable(num()), null));
const word = optional(orElse(nullable(str()), null));

/** The part of a hub's state that is read; whatever else it says is left. An attribute that makes no sense is no attribute. */
export const ENTITY_STATE = obj(
  {
    entity_id: str(),
    state: str(),
    attributes: obj(
      {
        friendly_name: word,
        device_class: word,
        unit_of_measurement: word,
        hvac_action: word,
        brightness: reading,
        temperature: reading,
        current_temperature: reading,
      },
      { strict: false },
    ),
  },
  { strict: false },
);
export type EntityState = Infer<typeof ENTITY_STATE>;

const ALWAYS = new Set(["light", "scene"]);
const IF_ALLOWED = new Set(["switch", "fan", "input_boolean"]);
const OPENINGS = new Set(["door", "window", "garage_door", "garage", "opening"]);
const MOVEMENT = new Set(["motion", "occupancy", "presence"]);

const domainOf = (entity: string): string => entity.slice(0, entity.indexOf("."));

/** "partlycloudy", "not_home" → words. */
const SKIES: Readonly<Record<string, string>> = { partlycloudy: "Partly cloudy", "clear-night": "Clear", "lightning-rainy": "Thunder", exceptional: "Unusual" };
function sentence(state: string): string {
  const words = SKIES[state] ?? state.replaceAll(/[_-]+/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const degrees = (value: number | null | undefined): string | null => (value === null || value === undefined ? null : `${Math.round(value)}°`);
const joined = (...parts: (string | null)[]): string => parts.filter((part) => part !== null).join(" · ");

interface Look {
  kind: HomeKind;
  words: string;
  on: boolean;
}

function lightLook({ state, attributes }: EntityState): Look {
  const on = state === "on";
  const level = on && attributes.brightness ? `${Math.max(1, Math.round((attributes.brightness / 255) * 100))} %` : null;
  return { kind: "light", words: joined(on ? "On" : "Off", level), on };
}

function sensorLook({ state, attributes }: EntityState): Look {
  const value = Number(state);
  if (attributes.device_class === "temperature" && Number.isFinite(value)) return { kind: "climate", words: `${Math.round(value)}°`, on: false };
  return { kind: "sensor", words: attributes.unit_of_measurement ? `${state} ${attributes.unit_of_measurement}` : sentence(state), on: false };
}

function binaryLook({ state, attributes }: EntityState): Look {
  const on = state === "on";
  const of = attributes.device_class ?? "";
  if (OPENINGS.has(of)) return { kind: "door", words: on ? "Open" : "Closed", on };
  if (MOVEMENT.has(of)) return { kind: "motion", words: on ? "Movement" : "Quiet", on };
  return { kind: "sensor", words: on ? "On" : "Off", on };
}

/** How a kind of entity looks; none for a kind that is no one's business in the living room (people, alarms, cameras). */
function lookOf(entity: EntityState): Look | null {
  const { state, attributes } = entity;
  switch (domainOf(entity.entity_id)) {
    case "light":
      return lightLook(entity);
    case "switch":
    case "fan":
    case "input_boolean":
      return { kind: "plug", words: state === "on" ? "On" : "Off", on: state === "on" };
    case "scene":
      return { kind: "scene", words: "Scene", on: false };
    case "climate":
      return {
        kind: "climate",
        words: joined(degrees(attributes.current_temperature), sentence(attributes.hvac_action ?? state)),
        on: attributes.hvac_action === "heating" || attributes.hvac_action === "cooling",
      };
    case "weather":
      return { kind: "weather", words: joined(degrees(attributes.temperature), sentence(state)), on: false };
    case "lock":
      return { kind: "lock", words: sentence(state), on: state !== "locked" };
    case "cover":
      return { kind: "door", words: sentence(state), on: state !== "closed" };
    case "sensor":
      return sensorLook(entity);
    case "binary_sensor":
      return binaryLook(entity);
    default:
      return null;
  }
}

/** Whether the owner's entry may be worked from here. */
export function mayAct({ entity, control }: Shown): boolean {
  const domain = domainOf(entity);
  return (ALWAYS.has(domain) && control !== false) || (IF_ALLOWED.has(domain) && control === true);
}

/** The service that works it. */
export function actionFor(entity: string): { domain: string; service: "toggle" | "turn_on" } {
  const domain = domainOf(entity);
  return { domain, service: domain === "scene" ? "turn_on" : "toggle" };
}

/** Whether the hub has no word on it. A scene nobody has set yet is "unknown" and works. */
const isSilent = (entity: EntityState): boolean => entity.state === "unavailable" || (entity.state === "unknown" && domainOf(entity.entity_id) !== "scene");

/** The owner's list as tiles, in their order; an entity the hub doesn't have, or of a kind not shown, is left out. */
export function tilesOf(show: readonly Shown[], states: ReadonlyMap<string, EntityState>): HomeTile[] {
  return show.flatMap((shown, index): HomeTile[] => {
    const entity = states.get(shown.entity);
    const look = entity ? lookOf(entity) : null;
    if (!entity || !look) return [];
    const silent = isSilent(entity);
    return [
      {
        id: String(index),
        kind: look.kind,
        name: shown.name ?? entity.attributes.friendly_name ?? shown.entity,
        words: silent ? "Not answering" : look.words,
        on: !silent && look.on,
        acts: !silent && mayAct(shown),
      },
    ];
  });
}
