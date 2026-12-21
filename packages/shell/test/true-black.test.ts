import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  contrastRatio,
  DARK_CONTROLS,
  darkColors,
  GLASS,
  LIGHT_CONTROLS,
  LOGIN,
  lightColors,
  panelEdge,
  RISTRETTO_GLASS,
  RISTRETTO_NEUTRALS,
  TRUE_BLACK,
  WINDOW_LIGHTS,
} from "@dashios/ui";
import { DARK_TERMINAL } from "../apps/terminal/lib/palette.ts";
import { BATTERY_PANEL } from "../src/battery/lib/panel.tsx";
import { GRID } from "../src/control-center/layout.ts";
import { gtkColors } from "../src/shared/appearance/gtk-colors.ts";

// Dark is true black everywhere Dashi draws (docs/design.html, "Neutrals, and
// Dark is true black"): Control Center, Settings, GTK's colours, Terminal, the
// login screen and the compositor's title bars take their grounds from
// TRUE_BLACK (Ristretto's neutrals), and their inks and controls still meet
// CO-6 on every one.

const repo = join(import.meta.dir, "../../..");

describe("Control Center's and Settings' controls on true black", () => {
  const grounds = { panel: DARK_CONTROLS.surface, "off tile and card": DARK_CONTROLS.off, window: DARK_CONTROLS.window, sidebar: DARK_CONTROLS.sidebar };

  test("the panel and Settings' window are the black ground; tiles, cards and the sidebar its lifts", () => {
    expect(DARK_CONTROLS.surface).toBe(TRUE_BLACK.ground);
    expect(DARK_CONTROLS.window).toBe(TRUE_BLACK.ground);
    expect(DARK_CONTROLS.sidebar).toBe(TRUE_BLACK.lift);
    expect(DARK_CONTROLS.off).toBe(TRUE_BLACK.raised);
  });

  for (const [name, ground] of Object.entries(grounds)) {
    test(`words and muted words are AA on the ${name}`, () => {
      const inks = ["text", "muted", "offInk"] as const;
      expect(inks.filter((ink) => contrastRatio(DARK_CONTROLS[ink], ground) < 4.5)).toEqual([]);
    });
    test(`the accent, the slider's milk and the lavender ring stand 3:1 on the ${name}`, () => {
      const edges = ["on", "fill", "focus"] as const;
      expect(edges.filter((edge) => contrastRatio(DARK_CONTROLS[edge], ground) < 3)).toEqual([]);
    });
  }

  test("on is the one on (CO-2): the accent's selection under onAccent, a fill even on an off tile", () => {
    expect(DARK_CONTROLS.on).toBe(darkColors.selection);
    expect(DARK_CONTROLS.onInk).toBe(darkColors.onAccent);
    expect(LIGHT_CONTROLS.on).toBe(lightColors.selection);
    expect(contrastRatio(DARK_CONTROLS.on, DARK_CONTROLS.off)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(DARK_CONTROLS.onInk, DARK_CONTROLS.on)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(DARK_CONTROLS.fillInk, DARK_CONTROLS.fill)).toBeGreaterThanOrEqual(4.5);
  });

  test("a floating panel takes a hairline on black, where its shadow does nothing, and nothing in Light", () => {
    expect(panelEdge(true, 21)).toEqual({ padding: 20, borderWidth: 1, borderColor: TRUE_BLACK.edge });
    expect(panelEdge(false, 21)).toEqual({ padding: 21 });
  });

  // The rows of Control Center's pages are sized from GRID.width less the
  // padding, so a hairline that added to the padding cut their right ends.
  test("the hairline comes out of the padding: the content box is Light's in Dark", () => {
    for (const padding of [GRID.padding, BATTERY_PANEL.padding]) {
      const dark = panelEdge(true, padding);
      expect(dark.padding + (dark.borderWidth ?? 0)).toBe(padding);
    }
  });

  test("Light is Ristretto's: the window's grey, white cards and tiles, the thick glass's twin for the sidebar", () => {
    const day = RISTRETTO_NEUTRALS.light;
    expect([LIGHT_CONTROLS.surface, LIGHT_CONTROLS.off, LIGHT_CONTROLS.window, LIGHT_CONTROLS.sidebar]).toEqual([
      day.window,
      day.card,
      day.window,
      GLASS.levels.thick.light.solid,
    ]);
  });
});

test("GTK apps' window and view are the black ground, their headerbar the compositor's title bar (D840)", () => {
  const dark = gtkColors(true);
  expect(dark.window_bg_color).toBe(TRUE_BLACK.ground);
  expect(dark.view_bg_color).toBe(TRUE_BLACK.ground);
  expect(dark.headerbar_bg_color).toBe(TRUE_BLACK.lift);
  expect(dark.headerbar_backdrop_color).toBe(TRUE_BLACK.ground);
  expect(dark.window_fg_color).toBe(TRUE_BLACK.ink);
  const light = gtkColors(false);
  expect([light.window_bg_color, light.headerbar_bg_color, light.headerbar_backdrop_color]).toEqual([
    RISTRETTO_NEUTRALS.light.window,
    RISTRETTO_NEUTRALS.light.card,
    RISTRETTO_NEUTRALS.light.window,
  ]);
});

describe("the compositor's title bars are the theme's (design.html \"Title bars\", D840)", () => {
  const source = readFileSync(join(repo, "crates/dashi-comp/src/render/titlebar/colors.rs"), "utf8").toLowerCase();
  const arm = (dark: boolean, active: boolean): [string, string] | undefined => {
    const found = new RegExp(`\\(${dark}, ${active}\\) => \\(rgba::hex\\(0x([0-9a-f]{6})\\), rgba::hex\\(0x([0-9a-f]{6})\\)\\)`).exec(source);
    return found?.[1] === undefined || found[2] === undefined ? undefined : [`#${found[1]}`, `#${found[2]}`];
  };
  const named = (name: string): string | undefined => {
    const found = new RegExp(`const ${name}: rgba = rgba::hex\\(0x([0-9a-f]{6})\\);`).exec(source);
    return found?.[1] === undefined ? undefined : `#${found[1]}`;
  };
  const low = (hex: string): string => hex.toLowerCase();

  test("the bar is the card when focused and the window's ground when not, its title the text or sub", () => {
    for (const [dark, words] of [
      [false, RISTRETTO_NEUTRALS.light],
      [true, RISTRETTO_NEUTRALS.dark],
    ] as const) {
      expect(arm(dark, true)).toEqual([low(words.card), low(words.text)]);
      expect(arm(dark, false)).toEqual([low(words.window), low(words.sub)]);
    }
    expect(arm(true, true)?.[0]).toBe(low(TRUE_BLACK.lift));
    expect(arm(true, false)?.[0]).toBe(low(TRUE_BLACK.ground));
  });

  test("the three shapes sleep in the sub's ink, light red, peach and green in their mode's tones, faint without focus, as GTK's do", () => {
    for (const [mode, prefix] of [
      ["light", "LIGHT"],
      ["dark", "DARK"],
    ] as const) {
      const lights = WINDOW_LIGHTS[mode];
      expect([named(`${prefix}_CLOSE`.toLowerCase()), named(`${prefix}_MINIMIZE`.toLowerCase()), named(`${prefix}_ZOOM`.toLowerCase())]).toEqual([
        low(lights.close),
        low(lights.minimize),
        low(lights.zoom),
      ]);
      expect(named(`${prefix}_FAINT`.toLowerCase())).toBe(low(lights.inactive));
      // Asleep (M4, D1192): the sub's ink, as the theme's rest.
      expect(named(`${prefix}_REST`.toLowerCase())).toBe(low(lights.rest));
      expect(lights.rest).toBe(RISTRETTO_NEUTRALS[mode].sub);
    }
    // Over an app's own ground neither sub reads on (D1546): Ristretto's tile faces.
    expect([named("pale"), named("deep")]).toEqual([low(RISTRETTO_GLASS.milk), low(RISTRETTO_GLASS.smoke)]);
  });
});

test("Terminal's Dark ground is the black ground, under Dashi's ink", () => {
  expect(DARK_TERMINAL.ground).toBe(TRUE_BLACK.ground);
  expect(DARK_TERMINAL.ink).toBe(TRUE_BLACK.ink);
});

test("by night the lock's and the login screen's words are white, over true black's sheet (LK-11)", () => {
  // Where no glass is drawn the sheet is the wallpaper under black: the words hold over it on white wallpaper too.
  expect(LOGIN.ground.slice(0, 7)).toBe(TRUE_BLACK.ground);
  const sheetOverWhite = "#666666";
  expect(contrastRatio(LOGIN.ink, sheetOverWhite)).toBeGreaterThanOrEqual(4.5);
  expect(LOGIN.ink).toBe("#FFFFFF");
  expect(LOGIN.muted).toBe(RISTRETTO_NEUTRALS.dark.sub);
});
