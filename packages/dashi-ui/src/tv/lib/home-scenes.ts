/**
 * The TV's home as a state: the home or at rest, where the ring is, and what a key does. Pure; home-control.ts runs it
 * and the views draw it.
 *
 * Rows from the top: the home's tiles in two, what plays, the apps, Close under an app that runs, the screen's buttons.
 * Back goes to rest; the key that leaves it does nothing else. The settings are their own place (settings-scenes.ts):
 * Back from their sections goes home, the ring on Settings.
 */

import { moveIn, type PlaceIn, type RowsOf } from "./rows.ts";
import { type SettingsAt, type SettingsShape, settingsKey } from "./settings-scenes.ts";
import type { TvKey } from "./types.ts";

export type HomeRow = "home" | "more" | "player" | "apps" | "close" | "buttons";
export const HOME_ROWS: readonly HomeRow[] = ["home", "more", "player", "apps", "close", "buttons"];
export type HomeRows = RowsOf<HomeRow>;
export type HomePlace = PlaceIn<HomeRow>;

export type HomeState = { scene: "rest" } | { scene: "home"; at: HomePlace } | { scene: "settings"; at: SettingsAt };
export interface HomeStep {
  state: HomeState;
  /** What was chosen. */
  chosen?: HomePlace;
  /** The setting to change, and which way. */
  setting?: { section: number; line: number; step: 1 | -1 };
}

/** Awake: on what was playing, else the first thing at home that can be worked, else the apps. */
export function homeAwake(rows: HomeRows): HomeState {
  const row = (["player", "home", "more", "apps", "buttons"] as const).find((name) => rows[name].length > 0) ?? "buttons";
  const stops = rows[row];
  // Play is the player's middle button.
  const index = (row === "player" ? stops[1] : stops[0])?.index ?? 0;
  return { scene: "home", at: { row, index } };
}

/** The ring where it still can be: the player may have gone from under it. */
export function homeSettled(state: HomeState, rows: HomeRows): HomeState {
  if (state.scene !== "home" || rows[state.at.row].some((stop) => stop.index === state.at.index)) return state;
  // Close goes with its app: the ring is on the app then.
  if (state.at.row === "close") return homeSettled({ scene: "home", at: { row: "apps", index: state.at.index } }, rows);
  const next = rows[state.at.row][0];
  return next ? { scene: "home", at: { row: state.at.row, index: next.index } } : homeAwake(rows);
}

/** The settings button, where Back from the settings leaves the ring. */
const SETTINGS_BUTTON: HomeState = { scene: "home", at: { row: "buttons", index: 0 } };

function settingsStep(at: SettingsAt, key: TvKey, sections: SettingsShape): HomeStep {
  const next = settingsKey(at, key, sections);
  if (!next.at) return { state: SETTINGS_BUTTON };
  return next.change ? { state: { scene: "settings", at: next.at }, setting: next.change } : { state: { scene: "settings", at: next.at } };
}

export function homeStep(state: HomeState, key: TvKey, rows: HomeRows, sections: SettingsShape = []): HomeStep {
  if (state.scene === "settings") return settingsStep(state.at, key, sections);
  const now = homeSettled(state, rows);
  if (now.scene !== "home") return { state: homeAwake(rows) };
  switch (key.kind) {
    case "move":
      return { state: { scene: "home", at: moveIn(HOME_ROWS, rows, now.at, key.direction) } };
    case "choose":
      return key.held ? { state: now } : { state: now, chosen: now.at };
    case "back":
      return key.held ? { state: now } : { state: { scene: "rest" } };
    default:
      return { state: now };
  }
}
