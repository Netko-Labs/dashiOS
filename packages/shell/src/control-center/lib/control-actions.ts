/**
 * What each tile does when it is pressed, opened, or slid, and how it is
 * drawn now (controls.tsx draws the tiles): Dashi's own controls from the
 * machine's snapshot (catalog.ts), applets' from their source
 * (applet-tiles.ts). One place decides what a press, Space, Return, and a
 * slider's drag do, so the pointer and the keyboard agree.
 */

import type { RistrettoName, TileLook, TilePress } from "@dashios/ui";
import type { AppletTile, AppletTileSource } from "../applet-tiles.ts";
import { levelOf, nextChoice, valueAt } from "../applet-tiles.ts";
import {
  type ControlKind,
  type ControlPage,
  type ControlSnapshot,
  controlColour,
  controlInfo,
  knobDeep,
  lightToggle,
  powerToggle,
  tileState,
} from "../catalog.ts";
import { BUILT_IN } from "../devices.ts";
import type { SnapshotSources } from "./snapshot.ts";

/** The keyboard light's level before the knob turned it off, so on brings it back. */
let lastLight: number | null = null;

export interface ControlActions extends SnapshotSources {
  applets?: AppletTileSource;
  onLock: () => void;
  onBattery?: () => void;
}

/** What the actions read: the actions themselves, the snapshot, and the applet tile by its key. */
export interface ControlScope {
  actions: ControlActions;
  snapshot: ControlSnapshot;
  applet(id: string): AppletTile | undefined;
}

function toggle(scope: ControlScope, id: string): void {
  const { devices, flags, laptop } = scope.actions;
  const { snapshot } = scope;
  switch (id) {
    case "wifi":
      return void devices.setWifi(snapshot.wifi !== true);
    case "bluetooth":
      return void devices.setBluetooth(snapshot.bluetooth !== true);
    case "focus":
      return flags.toggle("dnd");
    case "dark":
      return flags.toggle("dark");
    case "night":
      return flags.toggle("night");
    case "hotspot":
      return void devices.setHotspot(snapshot.hotspot !== true);
    case "mirror":
      return void scope.actions.mirror?.set(snapshot.mirroring !== true);
    case "power":
      if (snapshot.power) laptop?.modes.choose(powerToggle(snapshot.power));
      return;
    case "keyboard": {
      const light = snapshot.light;
      if (!light) return;
      if (light.level > 0) lastLight = light.level;
      laptop?.setLight(lightToggle(light, lastLight));
      return;
    }
    case "lock":
      return scope.actions.onLock();
    case "keepawake":
      if (snapshot.keepAwake?.on) scope.actions.keepAwake?.actions.turnOff();
      else scope.actions.keepAwake?.actions.turnOn(null);
      return;
  }
}

function appletPress(actions: ControlActions, tile: AppletTile): void {
  switch (tile.kind) {
    case "toggle":
      return actions.applets?.act(tile.key, { kind: "toggle", on: !tile.on });
    case "button":
      return actions.applets?.act(tile.key, { kind: "press" });
    case "choice": {
      const choice = nextChoice(tile);
      if (choice !== null) actions.applets?.act(tile.key, { kind: "choose", choice });
      return;
    }
    default:
      return actions.applets?.act(tile.key, { kind: "open" });
  }
}

/** Space, or a press on a round tile: toggle, do, or (a page-only tile) open. */
export function pressControl(scope: ControlScope, id: string, openPage: (page: ControlPage) => void): void {
  const tile = scope.applet(id);
  if (tile) return appletPress(scope.actions, tile);
  const info = controlInfo(id);
  if (!info) return;
  if (info.kind === "toggle" || info.kind === "button") return toggle(scope, id);
  if (info.kind === "battery") return scope.actions.onBattery?.();
  if (info.kind === "media") return void scope.actions.media?.raise?.().catch(() => {});
  if (info.page) openPage(info.page);
}

/** Return, or a wide tile's label: open its page (or the applet), else press. */
export function openControl(scope: ControlScope, id: string, openPage: (page: ControlPage) => void): void {
  const tile = scope.applet(id);
  if (tile) {
    // A choice's page lists its choices; it is the tile's own key.
    if (tile.kind === "choice") return openPage(tile.key as ControlPage);
    return scope.actions.applets?.act(tile.key, tile.kind === "button" ? { kind: "press" } : { kind: "open" });
  }
  const info = controlInfo(id);
  if (info?.page) return openPage(info.page);
  pressControl(scope, id, openPage);
}

/** A slider's level; null for anything else. */
export function levelOfControl(scope: ControlScope, id: string): number | null {
  if (id === "brightness") return scope.snapshot.brightness;
  if (id === "volume") return scope.snapshot.volume ? (scope.snapshot.volume.muted ? 0 : scope.snapshot.volume.level) : null;
  const tile = scope.applet(id);
  return tile?.kind === "slider" ? levelOf(tile) : null;
}

/** One dimmable screen's brightness: the built-in backlight, or a monitor over DDC/CI. */
export function setScreenLevel(actions: Pick<ControlActions, "devices" | "screens">, screen: string, level: number): void {
  if (screen === BUILT_IN.id) return actions.devices.setBrightnessLevel(level);
  actions.screens?.setLevel(screen, level);
}

export function setControlLevel(scope: ControlScope, id: string, level: number): void {
  if (id === "brightness") return setScreenLevel(scope.actions, scope.snapshot.screens?.[0]?.id ?? BUILT_IN.id, level);
  if (id === "volume") return scope.actions.devices.setVolumeLevel(level);
  const tile = scope.applet(id);
  if (tile?.kind === "slider") scope.actions.applets?.act(id, { kind: "set", value: valueAt(tile, level) });
}

/** How a tile is drawn now (its name, what it is set to, its glyph, on or off); null for one that isn't there. */
/** A tile's look with the colour its knob wears while on (CC-1): its Settings pane's, or null (an applet's: the accent). */
export type ControlLook = TileLook & { colour: RistrettoName | null };

/**
 * The word a round tile says under its name (D1160): a toggle's On or Off (the kit's, from `on`); a status, what it is
 * ("Connected"); a page or an applet's choice, its line; a button, nothing.
 */
function roundWord(kind: ControlKind | AppletTile["kind"] | undefined, detail: string | null): Pick<TileLook, "state"> {
  if (kind === "status" || kind === "page" || kind === "choice") return { state: detail };
  if (kind === "button") return { state: null };
  return {};
}

export function lookOf(scope: ControlScope, id: string): ControlLook | null {
  const tile = scope.applet(id);
  if (tile) {
    return {
      testID: `cc-${id}`,
      title: tile.title,
      detail: tile.detail,
      glyph: tile.glyph,
      on: tile.on,
      dim: !tile.running,
      colour: null,
      ...roundWord(tile.kind, tile.detail),
    };
  }
  const state = tileState(id, scope.snapshot);
  if (!state) return null;
  return {
    testID: `cc-${id}`,
    title: state.title,
    detail: state.detail,
    glyph: state.glyph,
    on: state.on,
    colour: controlColour(id),
    ...roundWord(controlInfo(id)?.kind, state.detail),
    ...(knobDeep(id) ? { deep: true } : {}),
    ...(state.detailGlyph ? { detailGlyph: state.detailGlyph } : {}),
  };
}

/** A wide tile's knob and label, a round tile's press. */
export function presentationOf(scope: ControlScope, id: string, openPage: (page: ControlPage) => void): TilePress {
  const tile = scope.applet(id);
  if (tile) {
    if (tile.kind === "status") return { onOpen: () => openControl(scope, id, openPage) };
    return { onToggle: () => pressControl(scope, id, openPage), onOpen: () => openControl(scope, id, openPage) };
  }
  const info = controlInfo(id);
  if (!info || info.kind === "status") return {};
  const knob = info.kind === "toggle" || info.kind === "button" ? { onToggle: () => pressControl(scope, id, openPage) } : {};
  return { ...knob, ...(info.page ? { onOpen: () => openPage(info.page as ControlPage) } : {}) };
}
