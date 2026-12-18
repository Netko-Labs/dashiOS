// Ristretto's values hold what design.html says of them (CO-1, CO-6, CO-14): each ink 4.5:1 on paper, each deep
// tone white-ready (words 4.5:1, a glyph 3:1), no two colours closer than 0.108 in OKLab by day (0.077 by night, since
// Ristretto refined calmed red towards maroon, D1471), and by night nothing dark
// on a colour. The kit's palettes are drawn from them (z2); contrast.test.ts and accent.test.ts hold those.
import { describe, expect, test } from "bun:test";
import {
  ACCENT_CHOICES,
  contrastRatio,
  deltaE,
  RISTRETTO,
  RISTRETTO_GLASS,
  RISTRETTO_MODES,
  RISTRETTO_NAMES,
  RISTRETTO_NEUTRALS,
  RISTRETTO_ROLES,
  RISTRETTO_TERMINAL,
} from "../src/index.ts";

const WHITE = "#FFFFFF";
/** How close two colours may come (OKLab): by night red and maroon are 0.077 apart since the calmer red (D1471). */
const NEAREST = { light: 0.108, dark: 0.077 } as const;
const BLACK = "#000000";

describe("Ristretto, colour by colour", () => {
  test("fourteen colours and the grey, each with every tone", () => {
    expect(RISTRETTO_NAMES).toHaveLength(15);
    for (const name of RISTRETTO_NAMES) expect(Object.keys(RISTRETTO[name]).sort()).toEqual(["dark", "deep", "ink", "light"]);
  });
  test("words in a colour use its ink: 4.5:1 on paper and on white by day, on paper, a card and black by night", () => {
    for (const name of RISTRETTO_NAMES) {
      const { ink } = RISTRETTO[name];
      expect(contrastRatio(ink.light, RISTRETTO_GLASS.paper.light)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(ink.light, WHITE)).toBeGreaterThanOrEqual(4.5);
      for (const ground of [RISTRETTO_GLASS.paper.dark, RISTRETTO_NEUTRALS.dark.card, BLACK])
        expect(contrastRatio(ink.dark, ground)).toBeGreaterThanOrEqual(4.5);
    }
  });
  test("the deep tones carry white: words 4.5:1, a glyph 3:1", () => {
    for (const name of RISTRETTO_NAMES) {
      expect(contrastRatio(RISTRETTO[name].deep.words, WHITE)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(RISTRETTO[name].deep.glyphs, WHITE)).toBeGreaterThanOrEqual(3);
    }
  });
  test("a glyph's Dark tone reads on smoke; no two colours are closer than 0.108 (OKLab) by day, 0.077 by night", () => {
    for (const name of RISTRETTO_NAMES) expect(contrastRatio(RISTRETTO[name].dark, RISTRETTO_GLASS.smoke)).toBeGreaterThanOrEqual(4.5);
    for (const tone of ["dark", "light"] as const)
      for (const [i, a] of RISTRETTO_NAMES.entries())
        for (const b of RISTRETTO_NAMES.slice(i + 1)) expect(deltaE(RISTRETTO[a][tone], RISTRETTO[b][tone])).toBeGreaterThanOrEqual(NEAREST[tone]);
  });
});

describe("Ristretto's roles", () => {
  test("ten accents to choose, mauve first; every role names one of the fifteen", () => {
    expect(ACCENT_CHOICES[0]).toBe("mauve");
    expect(ACCENT_CHOICES).toHaveLength(10);
    for (const name of [...ACCENT_CHOICES, ...Object.values(RISTRETTO_ROLES)]) expect(RISTRETTO_NAMES).toContain(name);
  });
  test("white words on every fill that carries them, both modes; by night never dark on colour", () => {
    for (const mode of ["light", "dark"] as const) {
      const m = RISTRETTO_MODES[mode];
      for (const fill of [m.onAccent, m.badge]) {
        expect(fill.words).toBe(WHITE);
        expect(contrastRatio(fill.fill, WHITE)).toBeGreaterThanOrEqual(4.5);
      }
    }
    const dark = RISTRETTO_MODES.dark;
    for (const fill of [dark.chosenRow, dark.selectedText]) expect(fill.words).toBe(WHITE);
  });
  test("the ring holds 3:1 on every window ground; the role inks hold 4.5:1 on paper", () => {
    expect(contrastRatio(RISTRETTO_MODES.light.focusRing, RISTRETTO_NEUTRALS.light.window)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(RISTRETTO_MODES.dark.focusRing, RISTRETTO_NEUTRALS.dark.card)).toBeGreaterThanOrEqual(3);
    for (const role of ["error", "warning", "success", "attention", "link"] as const) {
      expect(contrastRatio(RISTRETTO_MODES.light[role].ink, RISTRETTO_GLASS.paper.light)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(RISTRETTO_MODES.dark[role].ink, RISTRETTO_GLASS.paper.dark)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("Ristretto's neutrals and Terminal's sixteen", () => {
  test("text and secondary words hold 4.5:1 on the window, by day and on true black", () => {
    for (const mode of ["light", "dark"] as const) {
      const n = RISTRETTO_NEUTRALS[mode];
      expect(contrastRatio(n.text, n.window)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(n.sub, n.window)).toBeGreaterThanOrEqual(4.5);
    }
    expect(RISTRETTO_NEUTRALS.dark.window).toBe(BLACK);
  });
  test("a program's words (0 to 6 by day, 1 to 7 by night) hold 4.5:1 on Terminal's ground", () => {
    for (const colour of RISTRETTO_TERMINAL.light.normal.slice(0, 7))
      expect(contrastRatio(colour, RISTRETTO_TERMINAL.light.ground)).toBeGreaterThanOrEqual(4.5);
    for (const colour of RISTRETTO_TERMINAL.dark.normal.slice(1)) expect(contrastRatio(colour, RISTRETTO_TERMINAL.dark.ground)).toBeGreaterThanOrEqual(4.5);
  });
});
