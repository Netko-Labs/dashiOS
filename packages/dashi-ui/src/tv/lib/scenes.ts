/**
 * The TV's login screen as a state: which of its three scenes shows, where the ring is, and what a key does. Pure;
 * control.ts runs it and the views draw it.
 *
 * - `rest`: a picture and the clock. The key that wakes it does nothing else (letters from a real keyboard are the
 *   start of the password).
 * - `people`: who signs in, the home, and the screen's own buttons, in rows. Up and Down go to what is nearest.
 * - `keys`: the password.
 *
 * Back goes one scene up: the keys' Back takes a character away first.
 */

import { chooseKey, KEYS_START, type KeysState, moveKeys, onSubmit, wideKeyOf } from "./keys-grid.ts";
import type { Direction, Edit, TvKey } from "./types.ts";

export type RowName = "people" | "home" | "system";
/** Somewhere the ring can stop: its place in the row's list, and how far right of the screen's middle it is. */
export interface Stop {
  index: number;
  x: number;
}
/** The rows from the top; one with no stops is passed over. */
export type Rows = Readonly<Record<RowName, readonly Stop[]>>;
const ROW_ORDER: readonly RowName[] = ["people", "home", "system"];

export interface Place {
  row: RowName;
  index: number;
}
export type SceneState = { scene: "rest" } | { scene: "people"; at: Place } | { scene: "keys"; keys: KeysState };

export type SceneEffect = Edit | { kind: "person" | "tile" | "system"; index: number };

/** What the state is read against. */
export interface World {
  rows: Rows;
  /** Who is signing in: their place in the list, or null. */
  chosen: number | null;
  /** The field holds something. */
  typed: boolean;
  /** The password is being checked: the keys wait. */
  busy: boolean;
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

const nearest = (stops: readonly Stop[], x: number): Stop | undefined =>
  stops.reduce<Stop | undefined>((best, stop) => (best && Math.abs(best.x - x) <= Math.abs(stop.x - x) ? best : stop), undefined);

/** One step of the ring among the rows; it stops at the edges. */
export function moveAmong(rows: Rows, at: Place, direction: Direction): Place {
  const stops = rows[at.row];
  const here = stops.findIndex((stop) => stop.index === at.index);
  if (direction === "left" || direction === "right") {
    const next = stops[here + (direction === "left" ? -1 : 1)];
    return next ? { row: at.row, index: next.index } : at;
  }
  const from = ROW_ORDER.indexOf(at.row);
  const ahead = direction === "down" ? ROW_ORDER.slice(from + 1) : ROW_ORDER.slice(0, from).reverse();
  const row = ahead.find((name) => rows[name].length > 0);
  const next = row && nearest(rows[row], stops[here]?.x ?? 0);
  return row && next ? { row, index: next.index } : at;
}

/** The ring where it still can be: a tile may have stopped answering under it. */
export function settled(state: SceneState, world: World): SceneState {
  if (state.scene !== "people" || world.rows[state.at.row].some((stop) => stop.index === state.at.index)) return state;
  const next = world.rows[state.at.row][0];
  return next ? { scene: "people", at: { row: state.at.row, index: next.index } } : awake(world);
}

const EFFECT_OF = { people: "person", home: "tile", system: "system" } as const;

function choosePlace(at: Place): Step {
  const effect = { kind: EFFECT_OF[at.row], index: at.index };
  return at.row === "people" ? { state: { scene: "keys", keys: KEYS_START }, effect } : { state: { scene: "people", at }, effect };
}

/** Letters before the keys show: they are the password of who signed in last, when there is one. */
function typeAhead(text: string, world: World): Step {
  if (world.chosen === null) return { state: awake(world) };
  return { state: { scene: "keys", keys: onSubmit(KEYS_START) }, effect: { kind: "type", text } };
}

function stepPeople(at: Place, key: TvKey, world: World): Step {
  const stay: Step = { state: { scene: "people", at } };
  switch (key.kind) {
    case "move":
      return { state: { scene: "people", at: moveAmong(world.rows, at, key.direction) } };
    case "choose":
      return key.held ? stay : choosePlace(at);
    case "back":
      return key.held ? stay : { state: REST };
    case "text":
      return typeAhead(key.text, world);
    default:
      return stay;
  }
}

function stepKeys(keys: KeysState, key: TvKey, world: World): Step {
  const stay: Step = { state: { scene: "keys", keys } };
  if (key.kind === "move") return { state: { scene: "keys", keys: moveKeys(keys, key.direction) } };
  if (world.busy) return stay;
  switch (key.kind) {
    case "choose": {
      // A held Center would fill the field with one letter; only Erase is worth holding.
      if (key.held && wideKeyOf(keys) !== "erase") return stay;
      const { state, edit } = chooseKey(keys);
      return { state: { scene: "keys", keys: state }, ...(edit ? { effect: edit } : {}) };
    }
    case "back":
      if (world.typed) return { ...stay, effect: { kind: "erase" } };
      // A held Back empties the field and stops there.
      return key.held ? stay : { state: awake(world) };
    case "backspace":
      return { ...stay, effect: { kind: "erase" } };
    case "text":
      return { state: { scene: "keys", keys: onSubmit(keys) }, effect: { kind: "type", text: key.text } };
    default:
      return stay;
  }
}

export function step(state: SceneState, key: TvKey, world: World): Step {
  const now = settled(state, world);
  if (now.scene === "rest") return key.kind === "text" ? typeAhead(key.text, world) : { state: awake(world) };
  return now.scene === "people" ? stepPeople(now.at, key, world) : stepKeys(now.keys, key, world);
}
