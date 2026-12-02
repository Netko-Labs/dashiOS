import { describe, expect, test } from "bun:test";
import { ACCENT_STEP, accentFromSetting, accentLabel, accentTokens, DEFAULT_ACCENT, isAccentName, nearestAccent } from "../src/theme/accent/index.ts";
import { contrast, hexToOklch, over } from "../src/theme/lib/oklch.ts";
import { darkColors, lightColors } from "../src/theme/palette.ts";
import { paletteFor } from "../src/theme/palette-for.ts";
import { ACCENT_CHOICES, RISTRETTO, RISTRETTO_NEUTRALS } from "../src/theme/ristretto.ts";

// CO-10 (decisions.md D835): the accent is one of Ristretto's ten, drawn the one way in each mode, and white words
// hold 4.5:1 on every fill it gives, under the pointer and held too (D833); by night it is the deep tone (CO-14).

const WHITE = "#FFFFFF";
/** A wash laid on a ground, as it is drawn. */
const laid = (wash: string, ground: string): string => over(wash.slice(0, 7), Number.parseInt(wash.slice(7) || "ff", 16) / 255, ground);

describe("the ten", () => {
  test("mauve first and by default; ten choices, each a Ristretto name", () => {
    expect(ACCENT_CHOICES).toHaveLength(10);
    expect(ACCENT_CHOICES[0]).toBe("mauve");
    expect(DEFAULT_ACCENT).toBe("mauve");
    for (const name of ACCENT_CHOICES) expect(isAccentName(name)).toBe(true);
    expect(isAccentName("kombu")).toBe(false);
    expect(accentLabel("sapphire")).toBe("Sapphire");
  });

  for (const name of ACCENT_CHOICES) {
    test(`${name}: white on every fill, both modes, and the washes keep the text readable by day`, () => {
      for (const dark of [false, true]) {
        const tokens = accentTokens(name, dark);
        const fills = [tokens.selection, tokens.selectionHover, tokens.selectionPressed, tokens.primary];
        expect(fills.filter((fill) => contrast(WHITE, fill) < 4.5)).toEqual([]);
        // A step deeper under the pointer: white only gains.
        expect(contrast(WHITE, tokens.selectionHover)).toBeGreaterThanOrEqual(contrast(WHITE, tokens.selection));
        expect(contrast(WHITE, tokens.selectionPressed)).toBeGreaterThanOrEqual(contrast(WHITE, tokens.selectionHover));
        expect(hexToOklch(tokens.selection).L - hexToOklch(tokens.selectionHover).L).toBeCloseTo(ACCENT_STEP, 2);
      }
      const night = accentTokens(name, true);
      expect(night.selection).toBe(RISTRETTO[name].deep.words);
      expect(night.selectionWash).toBe(RISTRETTO[name].deep.words);
      expect(night.accentInk).toBe(RISTRETTO[name].dark);
      const day = accentTokens(name, false);
      expect(day.accentInk).toBe(RISTRETTO[name].ink.light);
      expect([day.selection === RISTRETTO[name].light, day.selection === RISTRETTO[name].deep.words]).toContain(true);
      for (const ground of [RISTRETTO_NEUTRALS.light.window, RISTRETTO_NEUTRALS.light.card])
        for (const wash of [day.selectionWash, day.textSelection])
          expect(contrast(RISTRETTO_NEUTRALS.light.text, laid(wash, ground))).toBeGreaterThanOrEqual(4.5);
    });
  }

  test("by day mauve, red and blue fill in their Light tone, the rest in their deep tone", () => {
    const light = ACCENT_CHOICES.filter((name) => accentTokens(name, false).selection === RISTRETTO[name].light);
    expect(light).toEqual(["mauve", "red", "blue"]);
  });
});

describe("the palette with an accent", () => {
  test("mauve, or no accent, is palette.ts's sets themselves", () => {
    for (const dark of [false, true]) {
      const base = dark ? darkColors : lightColors;
      expect(paletteFor(dark)).toBe(base);
      expect(paletteFor(dark, null)).toBe(base);
      expect(paletteFor(dark, "mauve")).toBe(base);
    }
    expect(lightColors.selection).toBe("#8B00E7");
    expect(darkColors.selection).toBe("#AD33F8");
    expect(darkColors.selectionWash).toBe("#AD33F8");
    expect(lightColors.selectionWash).toBe("#8B00E733");
  });

  test("another accent changes only the keys the accent owns", () => {
    const owned = new Set(Object.keys(accentTokens("pink", false)));
    for (const dark of [false, true]) {
      const base = dark ? darkColors : lightColors;
      const pink = paletteFor(dark, "pink");
      for (const key of Object.keys(base) as (keyof typeof base)[]) if (!owned.has(key)) expect([key, pink[key]]).toEqual([key, base[key]]);
      expect(pink.selection).toBe(RISTRETTO.pink.deep.words);
      expect(pink.focusRing).toBe(base.focusRing);
      expect(pink.agent).toBe(base.agent);
      expect(paletteFor(dark, "pink")).toBe(pink);
    }
  });
});

describe("a choice saved before Mochi is read as the nearest of the ten (D862)", () => {
  test("names pass, presets map, a colour goes to the nearest hue, the wallpaper's and a grey to mauve", () => {
    expect(accentFromSetting("teal")).toBe("teal");
    expect(
      [{ preset: "kombu" }, { preset: "ai" }, { preset: "momo" }, { preset: "wasabi" }, { preset: "kuri" }, { preset: "nori" }].map(accentFromSetting),
    ).toEqual(["mauve", "blue", "pink", "green", "peach", "mauve"]);
    expect(accentFromSetting({ custom: "#2E9A1A" })).toBe("green");
    expect(accentFromSetting({ custom: "#E8B800" })).toBe("yellow");
    expect(accentFromSetting({ custom: "#777777" })).toBe("mauve");
    expect(accentFromSetting({ wallpaper: true })).toBe("mauve");
    for (const junk of [{ preset: "nope" }, { custom: "red" }, { custom: "#12" }, {}, { preset: "ai", custom: "#000000" }, 7, null, "kombu"])
      expect(accentFromSetting(junk)).toBeNull();
  });

  test("nearestAccent keeps a hue", () => {
    for (const name of ACCENT_CHOICES) expect(nearestAccent(RISTRETTO[name].light)).toBe(name);
  });
});
