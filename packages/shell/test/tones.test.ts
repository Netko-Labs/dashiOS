import { expect, test } from "bun:test";
import { contrastRatio, ON_COLOUR, TONE_ORDER, toneFor, toneOf } from "@dashios/ui";
import { PANES } from "../src/shared/settings/panes.ts";

// CO-16 (decisions.md D855): a letter tile standing in for an icon takes Ristretto's colours in one order, picked by
// its name, and carries its letter in white on the colour's fill in both modes (CO-14).
test("a letter tile's colour is the same for the same name, one of CO-16's fourteen, and white reads on it", () => {
  expect(toneFor("VLC")).toBe(toneFor("VLC"));
  for (const name of ["VLC", "Applet", "", "Firefox", "Kdenlive"]) {
    const colour = toneFor(name);
    expect((TONE_ORDER as readonly string[]).includes(colour)).toBe(true);
    for (const dark of [false, true]) expect(contrastRatio(ON_COLOUR, toneOf(colour, dark).fill)).toBeGreaterThanOrEqual(4.5);
  }
});

test("Settings' glyphs: Passwords isn't Lock Screen's padlock, and every pane has its own", () => {
  const glyph = (id: string) => PANES.find((pane) => pane.id === id)?.glyph;
  expect(glyph("passwords")).not.toBe(glyph("lock-screen"));
  expect(new Set(PANES.map((pane) => pane.glyph)).size).toBe(PANES.length);
});
