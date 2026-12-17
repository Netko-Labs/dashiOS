/** The TV's login screen as a state (D1702, D1712): the ring among the rows and the keys, and what each scene does with a key. */

import { expect, test } from "bun:test";
import { chooseKey, KEYS_START, type KeysState, keyRows, moveKeys, onSubmit } from "../src/tv/lib/keys-grid.ts";
import { centresOf, windowStart } from "../src/tv/lib/measures.ts";
import { moveIn } from "../src/tv/lib/rows.ts";
import { awake, REST, type Rows, type SceneState, step, type World } from "../src/tv/lib/scenes.ts";
import type { Direction, TvKey } from "../src/tv/lib/types.ts";

const go = (state: KeysState, steps: Direction[]): KeysState => steps.reduce(moveKeys, state);
const place = (state: KeysState) => [state.row, state.column];
const stops = (count: number, pitch: number) => centresOf(count, pitch).map((x, index) => ({ index, x }));
const CHOOSE: TvKey = { kind: "choose", held: false };
const BACK: TvKey = { kind: "back", held: false };

const ROWS: Rows = { people: stops(2, 150), home: stops(3, 170), system: stops(4, 170) };
const WORLD: World = { rows: ROWS, chosen: 1, pins: [false, false], ways: { pin: false, password: true }, typed: 0, busy: false };
const byPassword = (keys: KeysState): SceneState => ({ scene: "entry", entry: { by: "password", keys } });
const KEYS = byPassword(KEYS_START);
const among = (rows: Rows, at: { row: keyof Rows; index: number }, direction: Direction) => moveIn(["people", "home", "system"], rows, at, direction);

test("every printable ASCII character can be chosen", () => {
  const pages: KeysState[] = [KEYS_START, { ...KEYS_START, shift: true }, { ...KEYS_START, page: "marks" }];
  const reach = new Set([" ", ...pages.flatMap((page) => keyRows(page).flat())]);
  const missing = Array.from({ length: 95 }, (_, index) => String.fromCharCode(32 + index)).filter((char) => !reach.has(char));
  expect(missing).toEqual([]);
  for (const page of pages) expect(keyRows(page).map((row) => row.length)).toEqual([10, 10, 10, 10]);
});

test("among the keys a direction stops at the edge, and going down and up again keeps the column", () => {
  expect(place(go(KEYS_START, ["left"]))).toEqual([1, 0]);
  expect(place(go(KEYS_START, ["up", "up", "up"]))).toEqual([0, 0]);
  const wide = go(KEYS_START, ["right", "right", "right", "down", "down", "down", "down"]);
  expect(place(wide)).toEqual([4, 3]);
  expect(place(go(wide, ["up"]))).toEqual([3, 3]);
  // The wide keys are two columns each.
  expect(place(go(wide, ["right"]))).toEqual([4, 4]);
  expect(place(go(onSubmit(KEYS_START), ["right"]))).toEqual([4, 8]);
});

test("shift is for one letter", () => {
  const shifted = chooseKey({ ...KEYS_START, row: 4, column: 1 }).state;
  expect(shifted.shift).toBe(true);
  const letter = chooseKey({ ...shifted, row: 1, column: 1 });
  expect([letter.edit, letter.state.shift]).toEqual([{ kind: "type", text: "B" }, false]);
  expect(chooseKey({ ...shifted, row: 0, column: 0 }).state.shift).toBe(true);
});

test("between rows the ring goes to what is nearest, and passes over an empty row", () => {
  expect(among(ROWS, { row: "people", index: 1 }, "down")).toEqual({ row: "home", index: 1 });
  expect(among(ROWS, { row: "home", index: 2 }, "down")).toEqual({ row: "system", index: 2 });
  expect(among(ROWS, { row: "system", index: 3 }, "up")).toEqual({ row: "home", index: 2 });
  expect(among({ ...ROWS, home: [] }, { row: "people", index: 0 }, "down")).toEqual({ row: "system", index: 1 });
  expect(among(ROWS, { row: "people", index: 1 }, "right")).toEqual({ row: "people", index: 1 });
  expect(among(ROWS, { row: "people", index: 1 }, "up")).toEqual({ row: "people", index: 1 });
});

test("the ring skips a tile that only tells", () => {
  const rows = { ...ROWS, home: ROWS.home.filter((stop) => stop.index !== 1) };
  expect(among(rows, { row: "home", index: 0 }, "right")).toEqual({ row: "home", index: 2 });
});

test("the key that wakes the screen does nothing else", () => {
  for (const key of [CHOOSE, BACK, { kind: "move", direction: "down" }, { kind: "other" }] satisfies TvKey[])
    expect(step(REST, key, WORLD)).toEqual({ state: { scene: "people", at: { row: "people", index: 1 } } });
  // Held down, it doesn't choose the person who then shows.
  expect(step(awake(WORLD), { kind: "choose", held: true }, WORLD).effect).toBeUndefined();
});

test("letters from a real keyboard are the start of the password, once there is someone to sign in", () => {
  const typed = step(REST, { kind: "text", text: "a" }, WORLD);
  expect(typed).toEqual({ state: byPassword(onSubmit(KEYS_START)), effect: { kind: "type", text: "a" } });
  expect(step(REST, { kind: "text", text: "a" }, { ...WORLD, chosen: null })).toEqual({ state: { scene: "people", at: { row: "people", index: 0 } } });
});

test("Back takes a character away, then goes to the people, then to rest; held, it clears the field and stops there", () => {
  expect(step(KEYS, BACK, { ...WORLD, typed: 1 })).toEqual({ state: KEYS, effect: { kind: "erase" } });
  expect(step(KEYS, { kind: "back", held: true }, { ...WORLD, typed: 5 })).toEqual({ state: KEYS, effect: { kind: "clear" } });
  expect(step(KEYS, { kind: "back", held: true }, WORLD)).toEqual({ state: KEYS });
  expect(step(KEYS, BACK, WORLD).state).toEqual(awake(WORLD));
  expect(step(awake(WORLD), BACK, WORLD).state).toEqual(REST);
});

test("a held Center repeats Erase and nothing else", () => {
  const held: TvKey = { kind: "choose", held: true };
  expect(step(KEYS, held, WORLD).effect).toBeUndefined();
  expect(step(byPassword({ ...KEYS_START, row: 4, column: 6 }), held, WORLD).effect).toEqual({ kind: "erase" });
});

test("while a password is checked the keys wait", () => {
  expect(step(KEYS, CHOOSE, { ...WORLD, busy: true })).toEqual({ state: KEYS });
});

test("the ring leaves a tile that stops answering", () => {
  const at: SceneState = { scene: "people", at: { row: "home", index: 1 } };
  expect(step(at, CHOOSE, WORLD).effect).toEqual({ kind: "tile", index: 1 });
  const left = { ...WORLD, rows: { ...ROWS, home: ROWS.home.slice(0, 1) } };
  expect(step(at, CHOOSE, left).effect).toEqual({ kind: "tile", index: 0 });
  expect(step(at, CHOOSE, { ...WORLD, rows: { ...ROWS, home: [] } }).effect).toEqual({ kind: "person", index: 1 });
});

test("a row longer than its window keeps the ring in the middle until an end", () => {
  expect([0, 2, 3, 6].map((at) => windowStart(7, at, 5))).toEqual([0, 0, 1, 2]);
  expect(windowStart(2, 1, 5)).toBe(0);
});
