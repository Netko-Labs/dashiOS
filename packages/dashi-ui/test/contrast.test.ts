import { describe, expect, test } from "bun:test";
import { ON_AGENT, ON_DANGER } from "../src/theme/colors.ts";
import { contrastRatio, parseHex } from "../src/theme/contrast.ts";
import { GLASS } from "../src/theme/glass.ts";
import { darkColors, lightColors, type Palette, TRUE_BLACK } from "../src/theme/palette.ts";
import { RISTRETTO_NEUTRALS } from "../src/theme/ristretto.ts";
import { DARK_SURFACE, LIGHT_SURFACE, type Surface } from "../src/theme/surface.ts";

test("parseHex reads short, long, and translucent colors", () => {
  expect(parseHex("#fff")).toEqual({ rgb: [255, 255, 255], alpha: 1 });
  expect(parseHex("#1d1d1f")).toEqual({ rgb: [29, 29, 31], alpha: 1 });
  expect(parseHex("#00000080")?.alpha).toBeCloseTo(128 / 255);
  expect(parseHex("red")).toBeNull();
  expect(parseHex("#12345")).toBeNull();
});

test("contrastRatio matches WCAG's known pairs", () => {
  expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
  expect(contrastRatio("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
  // Order doesn't matter for opaque colors.
  expect(contrastRatio("#767676", "#ffffff")).toBeCloseTo(contrastRatio("#ffffff", "#767676"), 5);
  expect(contrastRatio("#767676", "#ffffff")).toBeGreaterThan(4.5);
  // A translucent ink is composited over its ground: fully clear is the ground itself.
  expect(contrastRatio("#00000000", "#ffffff")).toBeCloseTo(1, 5);
});

// CO-6 in docs/design.html: words 4.5:1 on their ground, control edges 3:1, both modes. Ristretto's inks hold 4.5:1 on
// paper and on a card's white by day (design.html "Ristretto"; ristretto.test.ts), where words in a colour sit; the
// window's grey takes words in the text and sub only (decisions.md D863).
const modes: ReadonlyArray<[string, Palette, Surface]> = [
  ["light", lightColors, LIGHT_SURFACE],
  ["dark", darkColors, DARK_SURFACE],
];

/** Words in a colour: errors, warnings, done, attention, links, the accent's and the agents' lines. */
const COLOUR_INKS = ["error", "warning", "success", "attention", "link", "accentInk", "agentInk", "batteryLow"] as const;

for (const [mode, colors, surface] of modes) {
  describe(`${mode} mode`, () => {
    const grounds = { window: surface.window, sidebar: surface.sidebar, card: surface.card };
    for (const [ground, value] of Object.entries(grounds)) {
      test(`the text and sub are AA on the ${ground}`, () => {
        expect((["text", "textMuted"] as const).filter((ink) => contrastRatio(colors[ink], value) < 4.5)).toEqual([]);
      });
      test(`a secondary button's edge and a check box are 3:1 on the ${ground}`, () => {
        expect(contrastRatio(colors.controlEdge, value)).toBeGreaterThanOrEqual(3);
        expect(contrastRatio(colors.checkbox, value)).toBeGreaterThanOrEqual(3);
      });
    }
    test("words in a colour are AA on a card", () => {
      expect(COLOUR_INKS.filter((ink) => contrastRatio(colors[ink], surface.card) < 4.5)).toEqual([]);
    });
    test("white is AA on the accent, on a destructive button and on the agents' fill, at rest, under the pointer and held (D833)", () => {
      const fills = [colors.selection, colors.selectionHover, colors.selectionPressed, colors.primary, colors.primaryHover, colors.primaryPressed];
      expect(fills.filter((fill) => contrastRatio(colors.onAccent, fill) < 4.5)).toEqual([]);
      expect([colors.danger, colors.dangerHover, colors.dangerPressed].filter((fill) => contrastRatio(ON_DANGER, fill) < 4.5)).toEqual([]);
      expect(contrastRatio(ON_AGENT, colors.agent)).toBeGreaterThanOrEqual(4.5);
    });
    test("the keyboard's ring is 3:1 on the window and a card (KB-2)", () => {
      for (const ground of [surface.window, surface.card]) expect(contrastRatio(colors.focusRing, ground)).toBeGreaterThanOrEqual(mode === "light" ? 3 : 4.5);
    });
    test("errors are red: the battery's last percent is the same token", () => {
      expect(colors.batteryLow).toBe(colors.error);
    });
  });
}

// CO-14: never black on colour by night. Each fill the palette gives words or a glyph is white on the colour's deep
// tone, 4.5:1 for words and 3:1 for a glyph; by day a wash keeps the text 4.5:1.
describe("words on colour (CO-14)", () => {
  const washes = ["selectionWash", "textSelection", "errorWash", "warningWash", "agentWash", "captureWash", "findWash"] as const;
  test("by night every wash that carries words is a deep tone under white", () => {
    for (const wash of washes) expect([wash, contrastRatio(darkColors.onWash, darkColors[wash]) >= 4.5]).toEqual([wash, true]);
    expect(darkColors.onWash).toBe("#FFFFFF");
    expect(darkColors.onSelection).toBe("#FFFFFF");
    expect(contrastRatio(darkColors.onMicrophoneWash, darkColors.microphoneWash)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio("#FFFFFF", darkColors.verified)).toBeGreaterThanOrEqual(3);
  });
  test("by day the text holds 4.5:1 on every wash, over the window and over a card", () => {
    for (const ground of [LIGHT_SURFACE.window, LIGHT_SURFACE.card])
      for (const wash of washes)
        expect([wash, ground, contrastRatio(lightColors.onWash, over(lightColors[wash], ground)) >= 4.5]).toEqual([wash, ground, true]);
    expect(lightColors.onWash).toBe(RISTRETTO_NEUTRALS.light.text);
  });
});

/** A translucent colour laid on an opaque ground, as it is drawn. */
function over(colour: string, ground: string): string {
  const fg = parseHex(colour);
  const bg = parseHex(ground);
  if (!fg || !bg) throw new Error(`not a color: ${fg ? ground : colour}`);
  const hex = (i: 0 | 1 | 2): string =>
    Math.round(fg.rgb[i] * fg.alpha + bg.rgb[i] * (1 - fg.alpha))
      .toString(16)
      .padStart(2, "0");
  return `#${hex(0)}${hex(1)}${hex(2)}`;
}

// True black (docs/design.html, "Neutrals, and Dark is true black"): Dark's ground is #000000, what sits on it lifts
// by Ristretto's near-black steps, and every ink and control edge still meets CO-6 on every surface token.
describe("true black", () => {
  const luminanceOf = (hex: string): number => contrastRatio(hex, "#000000");
  const surfaces = Object.entries(DARK_SURFACE) as [keyof Surface, string][];

  test("the ground is #000: the window, and media's canvas on it", () => {
    expect(TRUE_BLACK.ground).toBe("#000000");
    expect(DARK_SURFACE.window).toBe("#000000");
    expect(DARK_SURFACE.canvas).toBe("#000000");
  });

  test("every surface is the ground, Ristretto's card or raised step, or the sidebar's solid twin, near black (no grey wash)", () => {
    const steps: string[] = [TRUE_BLACK.ground, TRUE_BLACK.lift, TRUE_BLACK.raised, GLASS.levels.thick.dark.solid];
    expect(surfaces.filter(([, value]) => !steps.includes(value))).toEqual([]);
    expect(TRUE_BLACK.lift).toBe(RISTRETTO_NEUTRALS.dark.card);
    expect(TRUE_BLACK.raised).toBe(RISTRETTO_NEUTRALS.dark.raised);
    expect(luminanceOf(TRUE_BLACK.raised)).toBeGreaterThan(luminanceOf(TRUE_BLACK.lift));
    expect(luminanceOf(TRUE_BLACK.raised)).toBeLessThan(1.2);
  });

  test("a field in a card is sunk below it (CO-8)", () => {
    expect(luminanceOf(DARK_SURFACE.field)).toBeLessThan(luminanceOf(DARK_SURFACE.card));
  });

  test("the words are Ristretto's text and sub", () => {
    expect(darkColors.text).toBe(TRUE_BLACK.ink);
    expect(darkColors.text).toBe(RISTRETTO_NEUTRALS.dark.text);
    expect(darkColors.textMuted).toBe(RISTRETTO_NEUTRALS.dark.sub);
    expect(lightColors.textMuted).toBe(RISTRETTO_NEUTRALS.light.sub);
  });

  // Glass composited on black, as it sits over a black window or wallpaper.
  const onBlack = (glass: string): string => over(glass, "#000000");
  const grounds: Record<string, string> = {
    ...Object.fromEntries(surfaces),
    menu: onBlack(darkColors.menu),
    launcher: onBlack(darkColors.launcher),
    osd: onBlack(darkColors.osd),
    "menu bar": onBlack(darkColors.menuBar),
  };

  for (const [name, ground] of Object.entries(grounds)) {
    test(`the text, sub and the colours' words are AA on the ${name}`, () => {
      const inks = ["text", "textMuted", ...COLOUR_INKS] as const;
      expect(inks.filter((ink) => contrastRatio(darkColors[ink], ground) < 4.5)).toEqual([]);
    });
    test(`control edges, the focus ring and the agents' fill are 3:1 on the ${name}`, () => {
      const edges = ["controlEdge", "checkbox", "focusRing", "agent"] as const;
      expect(edges.filter((edge) => contrastRatio(darkColors[edge], ground) < 3)).toEqual([]);
    });
  }

  test("glass over the wallpaper is black, not a smoky grey", () => {
    for (const glass of [darkColors.menuBar, darkColors.dock]) expect(parseHex(glass)?.rgb).toEqual([0, 0, 0]);
  });

  test("hairlines are 8 to 12% white", () => {
    for (const line of [darkColors.separator, darkColors.menuBarEdge, darkColors.dockBorder, TRUE_BLACK.hairline, TRUE_BLACK.edge]) {
      const parsed = parseHex(line);
      expect(parsed?.rgb).toEqual([255, 255, 255]);
      expect(parsed?.alpha).toBeGreaterThanOrEqual(0.08);
      expect(parsed?.alpha).toBeLessThanOrEqual(0.125);
    }
  });
});

// DE-4: glass that holds text is opaque where glass isn't drawn (decisions.md D697).
describe("glass that holds text is opaque (DE-4)", () => {
  for (const [mode, colors] of [
    ["light", lightColors],
    ["dark", darkColors],
  ] as const) {
    test(`${mode}: the launcher and menus carry no alpha`, () => {
      expect(parseHex(colors.launcher)?.alpha).toBe(1);
      expect(parseHex(colors.menu)?.alpha).toBe(1);
    });
  }
});
