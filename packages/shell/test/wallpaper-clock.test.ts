// The lock's clock takes the wallpaper's colour (decisions.md D848; wallpaper/clock.ts, walls20.py's field): only
// colour is gathered, its hue is the picture's, its lightness the mode's; a picture with none is mauve. Dashi's own
// carry theirs in wallpapers.json.
import { describe, expect, test } from "bun:test";
import { hexToOklch, RISTRETTO } from "@dashi/ui";
import { clockColoursFor, gatherClockColours } from "../src/wallpaper/index.ts";

/** A `width` × `height` picture of one colour, with `spot` painted over its right half. */
function picture(ground: [number, number, number], spot?: [number, number, number], width = 192, height = 120): Uint8Array {
  const rgb = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) rgb.set(spot && x >= width / 2 ? spot : ground, (y * width + x) * 3);
  return rgb;
}

const hue = (hex: string): number => hexToOklch(hex).H;
const near = (a: number, b: number, within: number): boolean => Math.abs(((a - b + 540) % 360) - 180) <= within;

describe("gathering the clock's colour", () => {
  test("a milk table and black add no colour: the clock is mauve's hue", () => {
    const mauve = hexToOklch(RISTRETTO.mauve.dark).H;
    for (const [ground, dark] of [
      [[241, 236, 231], false],
      [[0, 0, 0], true],
    ] as const) {
      const colours = gatherClockColours(picture([...ground]), 192, 120, dark);
      for (const tone of Object.values(colours)) expect(near(hue(tone), mauve, 2)).toBe(true);
    }
  });

  test("a pink sweet gives a pink clock, light by night and a mid tone by day, lighter at the top", () => {
    const pink = RISTRETTO.pink.dark;
    const rgb: [number, number, number] = [1, 3, 5].map((i) => Number.parseInt(pink.slice(i, i + 2), 16)) as [number, number, number];
    const night = gatherClockColours(picture([0, 0, 0], rgb), 192, 120, true);
    const day = gatherClockColours(picture([241, 236, 231], rgb), 192, 120, false);
    expect(near(hue(night.middle), hue(pink), 12)).toBe(true);
    expect(hexToOklch(night.middle).L).toBeGreaterThan(0.8);
    expect(hexToOklch(day.middle).L).toBeLessThan(0.6);
    expect(hexToOklch(night.top).L).toBeGreaterThan(hexToOklch(night.foot).L);
  });
});

describe("Dashi's own carry theirs", () => {
  test("Mochi's and Riso's looks have colours; a photo has to be gathered; off the lock screen it is Mochi's", () => {
    const mochiDark = clockColoursFor({ mode: "fill" }, true);
    expect(mochiDark).not.toBeNull();
    expect(hexToOklch(mochiDark?.middle ?? "#000000").L).toBeGreaterThan(0.8);
    expect(clockColoursFor({ mode: "fill", path: "riso" }, false)).not.toBeNull();
    expect(clockColoursFor({ mode: "fill", path: "/home/alexk/Pictures/lake.jpg" }, true)).toBeNull();
    expect(clockColoursFor({ mode: "fill", path: "/home/alexk/Pictures/lake.jpg", lockScreen: false }, true)).toEqual(mochiDark);
  });
});
