// Text Editor's matches by night (design.html CO-16; decisions.md D1067): their words in their own colour where the
// host draws it (mirin's `highlightText`), white on yellow's deep tone; without one, the field's own words.

import { expect, test } from "bun:test";
import { darkColors } from "@dashios/ui";
import { findHighlights } from "../apps/editor/lib/status.ts";
import { contrast } from "../apps/terminal/lib/palette.ts";

const find = { query: "one", caseSensitive: false, matches: [0, 8], current: 1 };

test("every match names its words' colour when one is given", () => {
  expect(findHighlights(find, "#wash", "#deep", "#FFFFFF")).toEqual([
    { start: 0, end: 3, color: "#wash", textColor: "#FFFFFF" },
    { start: 8, end: 11, color: "#deep", textColor: "#FFFFFF" },
  ]);
  expect(findHighlights(find, "#wash", "#deep", null)[0]).toEqual({ start: 0, end: 3, color: "#wash" });
});

test("by night the words on a match hold 4.5:1, where the field's own fell to 3.7", () => {
  expect(contrast(darkColors.onWash, darkColors.findWash)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(darkColors.onWash, darkColors.findCurrent)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(darkColors.text, darkColors.findWash)).toBeLessThan(4.5);
});
