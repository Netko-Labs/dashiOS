import { describe, expect, test } from "bun:test";
import { rowLook } from "../src/selection.tsx";
import { darkColors, lightColors, type Palette } from "../src/theme/palette.ts";
import { DARK_SURFACE, LIGHT_SURFACE, type Surface } from "../src/theme/surface.ts";

// CO-6 and CO-9 (docs/design.html): words at 4.5:1 or more against their ground. The chosen row is by day the
// text on a 20 % wash of the accent, and by night white on the accent's deep tone (CO-14, D834), no bar. The
// launcher's glass is see-through, so its ground is checked over the darkest and the lightest wallpaper there can be.

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function rgba(hex: string): Rgb & { a: number } {
  const digits = hex.replace("#", "");
  const channel = (at: number): number => Number.parseInt(digits.slice(at, at + 2), 16) / 255;
  return { r: channel(0), g: channel(2), b: channel(4), a: digits.length === 8 ? channel(6) : 1 };
}

/** `top` painted over `under`, as the renderer blends. */
function over(top: string, under: Rgb): Rgb {
  const { r, g, b, a } = rgba(top);
  return { r: r * a + under.r * (1 - a), g: g * a + under.g * (1 - a), b: b * a + under.b * (1 - a) };
}

function luminance({ r, g, b }: Rgb): number {
  const linear = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

function contrast(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

const WALLPAPERS: Record<string, Rgb> = { white: { r: 1, g: 1, b: 1 }, black: { r: 0, g: 0, b: 0 } };
const MODES: Record<string, Palette> = { light: lightColors, dark: darkColors };

describe.each(Object.entries(MODES))("the launcher's selection in %s mode", (_mode, colors) => {
  test.each(Object.entries(WALLPAPERS))("the chosen row's words read at 4.5:1 or more over a %s wallpaper", (_wall, wallpaper) => {
    const glass = over(colors.launcher, wallpaper);
    const ground = over(colors.selectionWash, glass);
    expect(contrast(over(colors.onSelection, ground), ground)).toBeGreaterThanOrEqual(4.5);
  });

  test.each(Object.entries(WALLPAPERS))("a destructive row's red reads at 4.5:1 or more at rest over a %s wallpaper", (_wall, wallpaper) => {
    const glass = over(colors.launcher, wallpaper);
    expect(contrast(over(colors.error, glass), glass)).toBeGreaterThanOrEqual(4.5);
  });
});

test("by night the chosen row is the accent's deep tone, opaque, under white: never a dim wash (CO-14)", () => {
  expect(rgba(darkColors.selectionWash).a).toBe(1);
  expect(darkColors.onSelection).toBe("#FFFFFF");
  expect(contrast(rgba(darkColors.onSelection), rgba(darkColors.selectionWash))).toBeGreaterThanOrEqual(4.5);
});

// One selection look (CO-9): apps' lists, tables and sidebars choose with the launcher's look, on their own grounds,
// and on menus' glass (Files' path suggestions, Force Quit).
const SURFACES: Record<string, Surface> = { light: LIGHT_SURFACE, dark: DARK_SURFACE };

describe.each(Object.entries(MODES))("a chosen row in a window in %s mode", (mode, colors) => {
  const surface = SURFACES[mode] as Surface;
  const grounds = { window: surface.window, sidebar: surface.sidebar, card: surface.card, field: surface.field, stripe: surface.stripe };

  test.each(Object.entries(grounds))("its words read at 4.5:1 or more on the %s", (_ground, value) => {
    const washed = over(colors.selectionWash, rgba(value));
    expect(contrast(over(colors.onSelection, washed), washed)).toBeGreaterThanOrEqual(4.5);
  });

  test.each(Object.entries(WALLPAPERS))("on a menu's glass over a %s wallpaper, its words read at 4.5:1", (_wall, wallpaper) => {
    const glass = over(colors.menu, wallpaper);
    const washed = over(colors.selectionWash, glass);
    expect(contrast(over(colors.onSelection, washed), washed)).toBeGreaterThanOrEqual(4.5);
  });
});

// Selected text in a field (CO-9): by day a 30 % wash under the field's own words, by night the deep tone under
// white (TextSelectionLook gives the field white words on it); either way it shows on the ground the field sits on.
describe.each(Object.entries(MODES))("selected text in a field in %s mode", (mode, colors) => {
  const surface = SURFACES[mode] as Surface;
  const sheet = (wallpaper: Rgb): Rgb => over(colors.tile, over(colors.menu, wallpaper));
  const grounds: Record<string, Rgb> = {
    window: rgba(surface.window),
    sidebar: rgba(surface.sidebar),
    card: rgba(surface.card),
    field: rgba(surface.field),
    "tile on a card": over(colors.tile, rgba(surface.card)),
    "sheet's field over a white wallpaper": sheet(WALLPAPERS.white as Rgb),
    "sheet's field over a black wallpaper": sheet(WALLPAPERS.black as Rgb),
  };
  const words = mode === "dark" ? colors.onSelection : colors.text;

  test.each(Object.entries(grounds))("it stands out at 1.3:1 or more on the %s, under words at 4.5:1", (_ground, ground) => {
    const washed = over(colors.textSelection, ground);
    expect(contrast(washed, ground)).toBeGreaterThanOrEqual(1.3);
    expect(contrast(over(words, washed), washed)).toBeGreaterThanOrEqual(4.5);
  });

  test("it is at least as strong as a row's wash", () => {
    expect(rgba(colors.textSelection).a).toBeGreaterThanOrEqual(rgba(colors.selectionWash).a);
  });
});

describe("rowLook", () => {
  test("a chosen row is the wash, with every word and glyph onSelection; at rest, glyphs are muted", () => {
    for (const colors of [lightColors, darkColors]) {
      expect(rowLook(colors, true)).toEqual({
        ground: colors.selectionWash,
        hover: colors.selectionWash,
        ink: colors.onSelection,
        quiet: colors.onSelection,
        glyph: colors.onSelection,
      });
    }
    const rest = rowLook(darkColors, false);
    expect([rest.ink, rest.quiet, rest.glyph, rest.hover]).toEqual([darkColors.text, darkColors.textMuted, darkColors.textMuted, darkColors.button]);
  });

  test("by day a chosen row is a wash under the text, never the accent's fill under white", () => {
    const look = rowLook(lightColors, true);
    expect([look.ground, look.hover]).not.toContain(lightColors.selection);
    expect(look.ink).toBe(lightColors.text);
  });
});

// Find's matches in a document (Text Editor, CO-16): by day the text on a 40 % wash of yellow and the current one on
// its full Light tone; by night white on yellow's deep tone, the current one deeper.
describe.each(Object.entries(MODES))("find's matches in %s mode", (mode, colors) => {
  const card = rgba((SURFACES[mode] as Surface).card);
  const words = rgba(mode === "dark" ? colors.onWash : colors.text);
  test("words read at 4.5:1 or more on every match and on the current one", () => {
    for (const wash of [colors.findWash, colors.findCurrent]) {
      const ground = over(wash, card);
      expect(contrast(words, ground)).toBeGreaterThanOrEqual(4.5);
    }
  });
  test("the current match stands apart from the others", () => {
    expect(contrast(over(colors.findCurrent, card), over(colors.findWash, card))).toBeGreaterThan(1.2);
  });
});
