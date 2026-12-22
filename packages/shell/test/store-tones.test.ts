import { expect, test } from "bun:test";
import { contrastRatio, ON_COLOUR, TONE_ORDER, toneOf } from "@dashios/ui";
import { tileOf } from "../apps/software/lib/applets/words.ts";
import { CATEGORY_COLOURS } from "../apps/software/lib/glyphs.ts";

// CO-16: colour that only tells things apart takes Ristretto's colours in one order; a category's tile is the colour's
// tile under a white glyph, its deep glyph tone by night (CO-14).
test("store categories take Ristretto's colours in CO-16's order, one each", () => {
  const colours = Object.values(CATEGORY_COLOURS);
  expect(colours).toEqual(TONE_ORDER.slice(0, colours.length));
  expect(new Set(colours).size).toBe(colours.length);
  for (const name of colours) expect(contrastRatio(ON_COLOUR, toneOf(name, true).tile)).toBeGreaterThanOrEqual(3);
});

test("an applet category wears its nearest Flathub category's colour", () => {
  expect(tileOf("media").colour).toBe(CATEGORY_COLOURS.AudioVideo ?? "overlay");
  expect(tileOf("developer").colour).toBe(CATEGORY_COLOURS.Development ?? "overlay");
});
