/** Giving a PIN or a password with a remote, as a state (D1712). */

import { expect, test } from "bun:test";
import { type EntryState, type EntryWorld, edited, entryStart, entryStep } from "../src/tv/lib/entry.ts";
import { movePin, PIN_KEYS } from "../src/tv/lib/pin-grid.ts";
import type { TvKey } from "../src/tv/lib/types.ts";

const BOTH: EntryWorld = { ways: { pin: true, password: true }, typed: 0, busy: false };
const ONLY_PIN: EntryWorld = { ...BOTH, ways: { pin: true, password: false } };
const CHOOSE: TvKey = { kind: "choose", held: false };
const BACK: TvKey = { kind: "back", held: false };
const PIN = entryStart(BOTH.ways);
const at = (key: Extract<EntryState, { by: "pin" }>["at"]): EntryState => ({ by: "pin", at: key });

test("the ring starts on 5, stops at the edges, and reaches the password only where there is one", () => {
  expect(PIN).toEqual(at("5"));
  expect([movePin("1", "left", true), movePin("1", "up", true), movePin("9", "right", true)]).toEqual(["1", "1", "9"]);
  for (const key of ["erase", "0", "submit"] as const) {
    expect(movePin(key, "down", true)).toBe("password");
    expect(movePin(key, "down", false)).toBe(key);
  }
  expect(movePin("password", "up", true)).toBe("0");
  expect(PIN_KEYS.length).toBe(12);
});

test("a PIN has four to twelve digits", () => {
  expect(entryStep(at("submit"), CHOOSE, { ...BOTH, typed: 3 }).edit).toBeUndefined();
  expect(entryStep(at("submit"), CHOOSE, { ...BOTH, typed: 4 }).edit).toEqual({ kind: "submit" });
  expect(entryStep(at("7"), CHOOSE, { ...BOTH, typed: 11 }).edit).toEqual({ kind: "type", text: "7" });
  expect(entryStep(at("7"), CHOOSE, { ...BOTH, typed: 12 }).edit).toBeUndefined();
});

test("a held Center doesn't fill the field, and erases for as long as it is held on Erase", () => {
  const held: TvKey = { kind: "choose", held: true };
  expect(entryStep(at("7"), held, BOTH).edit).toBeUndefined();
  expect(entryStep(at("erase"), held, { ...BOTH, typed: 2 }).edit).toEqual({ kind: "erase" });
});

test("a real keyboard's digits go on the PIN and anything else is a password's, where one would answer", () => {
  expect(entryStep(PIN, { kind: "text", text: "4" }, BOTH)).toEqual({ state: at("submit"), edit: { kind: "type", text: "4" } });
  expect(entryStep(PIN, { kind: "text", text: "a" }, BOTH).state.by).toBe("password");
  expect(entryStep(PIN, { kind: "text", text: "a" }, ONLY_PIN)).toEqual({ state: PIN });
});

test("Back with nothing typed leaves from the PIN; a held one stops there", () => {
  expect(entryStep(PIN, BACK, BOTH)).toEqual({ state: PIN, leaves: true });
  expect(entryStep(PIN, { kind: "back", held: true }, BOTH)).toEqual({ state: PIN });
});

test("a PIN that was turned off leaves the password's keys", () => {
  expect(entryStep(PIN, { kind: "other" }, { ...BOTH, ways: { pin: false, password: true } }).state.by).toBe("password");
});

test("an edit is one character, all of them, or none", () => {
  expect([edited("a🫘", { kind: "erase" }), edited("ab", { kind: "clear" }), edited("ab", { kind: "submit" })]).toEqual(["a", "", null]);
});
