/**
 * Numbers are set, not typed (decisions.md D1106): one format for a span, a share and a range, and a note's preview
 * as it reads, its inline marks off.
 */

import { expect, test } from "bun:test";
import { formatSpan } from "../src/battery/history.ts";
import { batteryLine, leftWords } from "../src/keepawake/words.ts";
import { plainInline, preview } from "../src/shared/notes/text.ts";
import { spanWords } from "../src/shared/time/span.ts";

test("a span is one format: no zero before the minutes, no 00 min", () => {
  expect(spanWords(45)).toBe("45 min");
  expect(spanWords(120)).toBe("2 h");
  expect(spanWords(119)).toBe("1 h 59 min");
  expect(spanWords(125)).toBe("2 h 5 min");
  expect(spanWords(-3)).toBe("0 min");
  // Keep Awake and the battery say it the same way.
  expect(leftWords(2 * 3_600_000)).toBe("2 h");
  expect(leftWords(2 * 3_600_000 - 1)).toBe("2 h");
  expect(leftWords(119 * 60_000)).toBe("1 h 59 min");
  expect(formatSpan(2 * 3600 + 300)).toBe("2 h 5 min");
});

test("a share has no space before its %", () => {
  expect(batteryLine("none")).toBe("On battery it sleeps at 10%");
});

test("a note's preview reads as words: its inline marks are taken off", () => {
  expect(preview("Run `bun test` here, then **ship** it")).toBe("Run bun test here, then ship it");
  expect(plainInline("see [the docs](https://example.org) and ![a map](map.png)")).toBe("see the docs and a map");
  expect(plainInline("*so* _very_ ~~old~~ __new__")).toBe("so very old new");
  // A mark inside a word stays.
  expect(plainInline("snake_case_name and 2*3*4")).toBe("snake_case_name and 2*3*4");
  expect(preview("- [ ] buy `oat` milk")).toBe("buy oat milk");
});
