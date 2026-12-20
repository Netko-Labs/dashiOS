/** The TV's settings pass over lines that only tell, and a prompt's matches take the ring from the keys (D1757). */

import { expect, test } from "bun:test";
import { KEYS_START } from "../src/tv/lib/keys-grid.ts";
import { matchesKey } from "../src/tv/lib/matches.tsx";
import { footFor } from "../src/tv/lib/settings.tsx";
import { actingLine, settingsKey } from "../src/tv/lib/settings-scenes.ts";
import type { TvKey } from "../src/tv/lib/types.ts";

const line = (acts: boolean, more: { opens?: boolean; asks?: boolean } = {}) => ({ acts, ...more });
const move = (direction: "up" | "down" | "left" | "right"): TvKey => ({ kind: "move", direction });
const CHOOSE: TvKey = { kind: "choose", held: false };
const BACK: TvKey = { kind: "back", held: false };

test("the ring stops only on lines that do something", () => {
  // Network: the cable only tells, then Wi-Fi and a network.
  const sections = [{ lines: [line(false), line(true), line(false), line(true, { opens: true })] }, { lines: [line(false)] }];
  const into = settingsKey({ section: 0, line: 0, inLines: false }, move("right"), sections).at;
  expect(into).toEqual({ section: 0, line: 1, inLines: true });
  const down = settingsKey({ section: 0, line: 1, inLines: true }, move("down"), sections).at;
  expect(down?.line).toBe(3);
  expect(settingsKey({ section: 0, line: 3, inLines: true }, move("down"), sections).at?.line).toBe(3);
  expect(settingsKey({ section: 0, line: 1, inLines: true }, move("up"), sections).at?.line).toBe(1);
  // A section of lines that only tell isn't gone into.
  expect(settingsKey({ section: 1, line: 0, inLines: false }, move("right"), sections).at).toEqual({ section: 1, line: 0, inLines: false });
  expect(actingLine([line(false), line(false)], 0)).toBe(-1);
});

test("the foot says only what the line with the ring does", () => {
  const base = { id: "x", name: "X", words: "" };
  expect(footFor({ ...base, acts: true })).toBe("Left and Right change it · Back goes to the sections");
  expect(footFor({ ...base, acts: true, opens: true })).toBe("Center opens it · Back goes to the sections");
  expect(footFor({ ...base, acts: true, asks: true })).toBe("Center changes it · Back goes to the sections");
  expect(footFor({ ...base, acts: false })).toBe("Back goes to the sections");
});

test("Left from the keys' first column goes to the matches, and Center there chooses one", () => {
  const keys = { by: "password" as const, keys: KEYS_START };
  expect(matchesKey(null, move("left"), 3, keys)).toEqual({ at: 0 });
  expect(matchesKey(null, move("left"), 0, keys)).toEqual({ at: null, passed: true });
  expect(matchesKey(null, move("left"), 3, { by: "password", keys: { ...KEYS_START, column: 4 } })).toEqual({ at: null, passed: true });
  expect(matchesKey(0, move("down"), 3, keys)).toEqual({ at: 1 });
  expect(matchesKey(2, move("down"), 3, keys)).toEqual({ at: 2 });
  expect(matchesKey(1, CHOOSE, 3, keys)).toEqual({ at: 1, chosen: 1 });
  expect(matchesKey(1, move("right"), 3, keys)).toEqual({ at: null });
  expect(matchesKey(1, BACK, 3, keys)).toEqual({ at: null });
  // The list got shorter as more was typed.
  expect(matchesKey(2, CHOOSE, 1, keys)).toEqual({ at: 0, chosen: 0 });
  expect(matchesKey(1, { kind: "text", text: "a" }, 3, keys)).toEqual({ at: 1, passed: true });
});
