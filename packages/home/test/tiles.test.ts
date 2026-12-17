/** Entities as tiles: what a glance reads, and what may be worked before anyone signs in. */

import { expect, test } from "bun:test";
import { type EntityState, mayAct, tilesOf } from "../src/tiles.ts";

const entity = (entityId: string, state: string, attributes: EntityState["attributes"] = {}): EntityState => ({ entity_id: entityId, state, attributes });
const states = (...all: EntityState[]) => new Map(all.map((each) => [each.entity_id, each]));
const words = (each: EntityState) => tilesOf([{ entity: each.entity_id }], states(each)).map((tile) => [tile.kind, tile.words, tile.on])[0];

test("each kind says its state in words", () => {
  expect(words(entity("light.sofa", "on", { brightness: 153 }))).toEqual(["light", "On · 60 %", true]);
  expect(words(entity("light.sofa", "off", { brightness: null }))).toEqual(["light", "Off", false]);
  expect(words(entity("climate.hall", "heat", { current_temperature: 20.6, hvac_action: "heating" }))).toEqual(["climate", "21° · Heating", true]);
  expect(words(entity("weather.home", "partlycloudy", { temperature: 11.8 }))).toEqual(["weather", "12° · Partly cloudy", false]);
  expect(words(entity("lock.front", "locked"))).toEqual(["lock", "Locked", false]);
  expect(words(entity("binary_sensor.back", "on", { device_class: "door" }))).toEqual(["door", "Open", true]);
  expect(words(entity("sensor.bath", "21.4", { device_class: "temperature" }))).toEqual(["climate", "21°", false]);
  expect(words(entity("sensor.power", "312", { unit_of_measurement: "W" }))).toEqual(["sensor", "312 W", false]);
  expect(words(entity("scene.movie", "unknown"))).toEqual(["scene", "Scene", false]);
});

test("people, alarms and cameras are no tile, listed or not", () => {
  for (const id of ["person.sam", "device_tracker.phone", "alarm_control_panel.home", "camera.porch"]) expect(words(entity(id, "home"))).toBeUndefined();
});

test("lights and scenes may be worked, a plug when the owner says so, a lock or a door never", () => {
  expect(mayAct({ entity: "light.sofa" })).toBe(true);
  expect(mayAct({ entity: "scene.movie" })).toBe(true);
  expect(mayAct({ entity: "light.sofa", control: false })).toBe(false);
  expect(mayAct({ entity: "switch.kettle" })).toBe(false);
  expect(mayAct({ entity: "switch.kettle", control: true })).toBe(true);
  for (const entity of ["lock.front", "cover.garage", "climate.hall"]) expect(mayAct({ entity, control: true })).toBe(false);
});

test("the owner's order and names; what the hub lacks is left out, what it can't reach says so", () => {
  const show = [{ entity: "light.b", name: "Reading lamp" }, { entity: "light.gone" }, { entity: "light.a" }];
  const tiles = tilesOf(show, states(entity("light.a", "unavailable", { friendly_name: "Sofa" }), entity("light.b", "on")));
  expect(tiles.map(({ id, name, words, acts }) => [id, name, words, acts])).toEqual([
    ["0", "Reading lamp", "On", true],
    ["2", "Sofa", "Not answering", false],
  ]);
});
