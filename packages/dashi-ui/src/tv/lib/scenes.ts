/**
 * The TV's login screen and lock as a state: which of their three scenes shows, where the ring is, and what a key does.
 * Pure; control.ts runs it and the views draw it.
 *
 * - `rest`: a picture and the clock. The key that wakes it does nothing else (characters from a real keyboard are the
 *   start of the PIN or the password).
 * - `people`: who signs in, the home, and the screen's own buttons, in rows. Up and Down go to what is nearest.
 * - `entry`: the PIN or the password (entry.ts).
 *
 * Back goes one scene up.
 */

import { type EntryState, type EntryWorld, entrySettled, entryStart, entryStep } from "./entry.ts";
import { moveIn, type PlaceIn, type RowsOf } from "./rows.ts";
import type { Edit, TvKey } from "./types.ts";

export type RowName = "people" | "home" | "system";
export type Rows = RowsOf<RowName>;
export type Place = PlaceIn<RowName>;
/** The rows from the top. */
const ROWS: readonly RowName[] = ["people", "home", "system"];

export type SceneState = { scene: "rest" } | { scene: "people"; at: Place } | { scene: "entry"; entry: EntryState };

export type SceneEffect = Edit | { kind: "person" | "tile" | "system"; index: number };

/** What the state is read against. */
export interface World extends EntryWorld {
  rows: Rows;
  /** Who is signing in: their place in the list, or null. `ways` are theirs. */
  chosen: number | null;
  /** Whether each person has a PIN that would answer. */
  pins: readonly boolean[];
}
export interface Step {
  state: SceneState;
  effect?: SceneEffect;
}

export const REST: SceneState = { scene: "rest" };

/** Awake, the ring on who signed in last, else on the first thing there is. */
export function awake({ rows, chosen }: World): SceneState {
  const people = rows.people;
  const last = people.find((stop) => stop.index === chosen) ?? people[0];
  if (last) return { scene: "people", at: { row: "people", index: last.index } };
  return { scene: "people", at: { row: "system", index: rows.system[0]?.index ?? 0 } };
}

/** The ring where it still can be: a tile may have stopped answering under it, or a PIN been turned off. */
export function settled(state: SceneState, world: World): SceneState {
  if (state.scene === "entry") return { scene: "entry", entry: entrySettled(state.entry, world.ways) };
  if (state.scene !== "people" || world.rows[state.at.row].some((stop) => stop.index === state.at.index)) return state;
  const next = world.rows[state.at.row][0];
  return next ? { scene: "people", at: { row: state.at.row, index: next.index } } : awake(world);
}

const EFFECT_OF = { people: "person", home: "tile", system: "system" } as const;

function choosePlace(at: Place, world: World): Step {
  const effect = { kind: EFFECT_OF[at.row], index: at.index };
  if (at.row !== "people") return { state: { scene: "people", at }, effect };
  return { state: { scene: "entry", entry: entryStart({ pin: world.pins[at.index] === true, password: true }) }, effect };
}

function stepEntry(entry: EntryState, key: TvKey, world: World): Step {
  const { state, edit, leaves } = entryStep(entry, key, world);
  return { state: leaves ? awake(world) : { scene: "entry", entry: state }, ...(edit ? { effect: edit } : {}) };
}

/** Characters before the keys show are for who signed in last, when there is one. */
const typeAhead = (key: TvKey, world: World): Step => (world.chosen === null ? { state: awake(world) } : stepEntry(entryStart(world.ways), key, world));

function stepPeople(at: Place, key: TvKey, world: World): Step {
  const stay: Step = { state: { scene: "people", at } };
  switch (key.kind) {
    case "move":
      return { state: { scene: "people", at: moveIn(ROWS, world.rows, at, key.direction) } };
    case "choose":
      return key.held ? stay : choosePlace(at, world);
    case "back":
      return key.held ? stay : { state: REST };
    case "text":
      return typeAhead(key, world);
    default:
      return stay;
  }
}

export function step(state: SceneState, key: TvKey, world: World): Step {
  const now = settled(state, world);
  if (now.scene === "rest") return key.kind === "text" ? typeAhead(key, world) : { state: awake(world) };
  return now.scene === "people" ? stepPeople(now.at, key, world) : stepEntry(now.entry, key, world);
}
