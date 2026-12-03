// Text size reaches Calculator (TY-3, D1253): its keys and their labels, the line, the words under it and the tape
// grow with the person's size, and so does the least window they need; a window under it grows to it on a change.
import { expect, test } from "bun:test";
import {
  displayAt,
  KEY,
  keyAt,
  keyFontSize,
  keypadLayout,
  leastSize,
  lineRange,
  MIN_SIZE,
  sizeAtTextSize,
  TAPE_WIDTH,
  tapeWidthAt,
} from "../apps/calculator/lib/layout.ts";

test("at Default the measures are the ones it always had", () => {
  expect([keyAt(), displayAt(), tapeWidthAt()]).toEqual([KEY, 116, TAPE_WIDTH]);
  expect(leastSize(false, 1)).toEqual(MIN_SIZE);
  expect(keyFontSize(KEY)).toBe(24);
  expect(lineRange()).toEqual({ largest: 40, smallest: 22 });
});

test("at Largest the least key is 81 under a 36 label, the line runs 60 down to 33, and the least window grows", () => {
  expect(keyAt(1.5)).toBe(81);
  expect(keyFontSize(81, 1.5)).toBe(36);
  expect(lineRange(1.5)).toEqual({ largest: 60, smallest: 33 });
  const least = leastSize(true, 1.5);
  expect(least.width).toBeGreaterThan(leastSize(true).width);
  expect(least.height).toBeGreaterThan(MIN_SIZE.height);
  // The keypad in that window: keys at the least, never under it.
  expect(keypadLayout(least.width - tapeWidthAt(1.5), least.height, 1.5).side).toBe(81);
});

test("a window under the new least grows to it; a larger one keeps its size", () => {
  expect(sizeAtTextSize({ width: 300, height: 450 }, false, 1.5)).toEqual(leastSize(false, 1.5));
  expect(sizeAtTextSize({ width: 900, height: 900 }, false, 1.5)).toEqual({ width: 900, height: 900 });
});
