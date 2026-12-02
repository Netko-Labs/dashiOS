// The floor's ink for what a surface names (GL-5, D1003): a ground the ink allows at the floor's ratio is one every
// named colour keeps its own ratio on, on its fill or not; a need no ground can meet is left out; nothing named, or
// nothing harder than the sub on glass, sends no floor of its own.
import { expect, test } from "bun:test";
import { contrastRatio } from "../src/theme/contrast.ts";
import { FLOOR_RATIO, type FloorNeed, floorFor } from "../src/theme/floor.ts";
import { GLASS } from "../src/theme/glass.ts";
import { RISTRETTO, RISTRETTO_NAMES, RISTRETTO_NEUTRALS } from "../src/theme/ristretto.ts";
import { toneOf } from "../src/theme/tones.ts";

const linear = (s: number): number => (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4);
const encoded = (l: number): number => (l <= 0.0031308 ? 12.92 * l : 1.055 * l ** (1 / 2.4) - 0.055);
const byte = (v: number): string =>
  Math.round(Math.min(1, Math.max(0, v)) * 255)
    .toString(16)
    .padStart(2, "0");
const greyHex = (v: number): string => `#${byte(v)}${byte(v)}${byte(v)}`;
const lum = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((at) => linear(Number.parseInt(hex.slice(at, at + 2), 16) / 255)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** The worst grey glass the floor lets through for `ink` at its ratio: the lightest by night, the darkest by day. */
function limitGround(ink: string, dark: boolean): number {
  const l = lum(ink);
  return encoded(dark ? (l + 0.05) / FLOOR_RATIO - 0.05 : FLOOR_RATIO * (l + 0.05) - 0.05);
}

/** White at the fill's α over a grey glass `v`, as the host draws it. */
const onFill = (v: number, dark: boolean): number => v * (1 - GLASS.fill[dark ? "dark" : "light"]) + GLASS.fill[dark ? "dark" : "light"];

/** The grain's worst grain for words by night (its light half) or by day (its dark half): it lands after the floor. */
const grained = (v: number, dark: boolean): number => v + (dark ? 1 : -1) * (GLASS.grain.amount / 2);

test("by night Control Center's words on a tile hold 4.5:1 on the glass the floor lets through (Off, 4.36 before)", () => {
  const floor = floorFor([{ colour: "sub", as: "words", onFill: true }], true);
  expect(floor).not.toBeNull();
  const ground = limitGround(floor?.ink ?? "#000000", true);
  const sub = RISTRETTO_NEUTRALS.dark.sub;
  // Its brightest grain too: the grain lands after the floor and the fill lifts it (4.43 on VM pixels without it).
  expect(contrastRatio(sub, greyHex(onFill(grained(ground, true), true)))).toBeGreaterThanOrEqual(4.6);
  // The plain floor alone lets the tile's words fall well under it.
  const plain = limitGround(sub, true);
  expect(contrastRatio(sub, greyHex(onFill(plain, true)))).toBeLessThan(4.5);
});

test("by night a red menu row holds 4.5:1: the floor's ink is red's Dark tone", () => {
  const floor = floorFor([{ colour: "red", as: "words" }], true);
  const ground = limitGround(floor?.ink ?? "#000000", true);
  expect(contrastRatio(RISTRETTO.red.dark, greyHex(grained(ground, true)))).toBeGreaterThanOrEqual(4.6);
  expect(floor?.ratio).toBe(FLOOR_RATIO);
});

test("by day a fill only helps dark words; a colour's ink asks more of the glass, a pale Light tone can't be helped", () => {
  expect(floorFor([], false)).toBeNull();
  expect(floorFor([{ colour: "sub", as: "words", onFill: true }], false)).toBeNull();
  const green = floorFor([{ colour: "green", as: "words" }], false);
  expect(green).not.toBeNull();
  const ground = limitGround(green?.ink ?? "#ffffff", false);
  expect(contrastRatio(RISTRETTO.green.ink.light, greyHex(ground))).toBeGreaterThanOrEqual(4.6);
  // Its darkest grain too, as far as white glass goes (only the grain puts the margin out of reach): over the rule's 4.5.
  expect(contrastRatio(RISTRETTO.green.ink.light, greyHex(grained(ground, false)))).toBeGreaterThanOrEqual(4.5);
  // Green's Light tone as a mark can't reach 3:1 on white: left out, never a solid glass for nothing.
  expect(floorFor([{ colour: "green", as: "mark" }], false)).toBeNull();
});

test("the hardest need wins, whatever the order", () => {
  const needs: FloorNeed[] = [
    { colour: "sub", as: "words", onFill: true },
    { colour: "red", as: "words" },
    { colour: "mauve", as: "mark" },
  ];
  expect(floorFor(needs, true)).toEqual(floorFor([...needs].reverse(), true));
  const red = floorFor([{ colour: "red", as: "words" }], true);
  const all = floorFor(needs, true);
  expect(lum(all?.ink ?? "#000000")).toBeLessThanOrEqual(lum(red?.ink ?? "#ffffff") + 1e-9);
});

test("an app's symbolic glyph in its own colour holds 3:1 on white by day, walked no deeper than it must (IC-7)", () => {
  for (const name of RISTRETTO_NAMES) {
    const glyph = toneOf(name, false).glyph;
    expect([name, contrastRatio(glyph, "#FFFFFF") >= 3]).toEqual([name, true]);
    if (contrastRatio(RISTRETTO[name].light, "#FFFFFF") >= 3) expect(glyph).toBe(RISTRETTO[name].light);
    expect(toneOf(name, true).glyph).toBe(RISTRETTO[name].dark);
  }
});
