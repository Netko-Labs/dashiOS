import { describe, expect, test } from "bun:test";
import { accentTokens, controlPalette, DARK_CONTROLS, LIGHT_CONTROLS, RISTRETTO } from "@dashios/ui";
import { AccentSync } from "../src/appearance/index.ts";
import { parseSettings } from "../src/settings/settings.ts";
import { gtk4Colors, gtkColors } from "../src/shared/appearance/gtk-colors.ts";
import { accentFill, gnomeAccent } from "../src/shared/appearance/index.ts";
import { FlagsStore, parseFlags } from "../src/shared/control-center/index.ts";

// The accent (CO-10, decisions.md D835, D862): one of Ristretto's ten by name, mauve by default; a choice saved
// before Mochi is read as the nearest of the ten.

describe("the accent's setting", () => {
  test("settings.json keeps one of the ten by name; a choice from before Mochi is read as the nearest; anything else is a problem", () => {
    const accent = (value: unknown) => parseSettings({ appearance: { accent: value } }).settings.appearance.accent;
    expect(accent("teal")).toBe("teal");
    expect(accent({ preset: "momo" })).toBe("pink");
    expect(accent({ preset: "kombu" })).toBe("mauve");
    expect(accent({ custom: "#2E9A1A" })).toBe("green");
    expect(accent({ wallpaper: true })).toBe("mauve");
    const bad = parseSettings({ appearance: { accent: "purple" } });
    expect(bad.settings.appearance.accent).toBeUndefined();
    expect(bad.problems.join()).toContain("appearance.accent");
  });

  test("the choice goes into Control Center's file; mauve, the default, is no key", () => {
    const flags = new FlagsStore(null);
    const accent = new AccentSync({ flags });
    accent.apply("sapphire");
    expect(flags.getSnapshot().accent).toBe("sapphire");
    accent.apply(undefined);
    expect("accent" in flags.getSnapshot()).toBe(false);
    accent.apply("mauve");
    expect(flags.getSnapshot().accent).toBeUndefined();
  });

  test("Control Center's file keeps the accent's name; anything else is none", () => {
    expect(parseFlags('{"dark":true,"accent":"pink"}')).toEqual({ dnd: false, dark: true, night: false, accent: "pink" });
    expect(parseFlags('{"accent":"#da4482"}')).toEqual({ dnd: false, dark: false, night: false });
    expect(parseFlags('{"accent":"kombu"}')).toEqual({ dnd: false, dark: false, night: false });
  });

  test("Increase contrast rides the same file, so every app's process paints from it (D1162); off is no key", () => {
    expect(parseFlags('{"contrast":true}')).toEqual({ dnd: false, dark: false, night: false, contrast: true });
    expect(parseFlags('{"contrast":"yes"}')).toEqual({ dnd: false, dark: false, night: false });
    const flags = new FlagsStore(null);
    let heard = 0;
    flags.subscribe(() => heard++);
    flags.set({ contrast: true });
    flags.set({ contrast: true });
    expect([flags.getSnapshot().contrast, heard]).toEqual([true, 1]);
    flags.set({ contrast: undefined });
    expect(["contrast" in flags.getSnapshot(), heard]).toEqual([false, 2]);
  });
});

describe("what the accent reaches", () => {
  test("mauve keeps every control and GTK colour the sets' own", () => {
    expect(controlPalette(false, "mauve")).toBe(LIGHT_CONTROLS);
    expect(controlPalette(true, null)).toBe(DARK_CONTROLS);
    expect(gtkColors(false).accent_bg_color).toBe(RISTRETTO.mauve.light);
    expect(gtkColors(true).accent_bg_color).toBe(RISTRETTO.mauve.deep.words);
    expect(gtkColors(true).accent_fg_color).toBe("#FFFFFF");
    expect(accentFill(null)).toBe(RISTRETTO.mauve.light);
    expect(gnomeAccent(null)).toBe("purple");
  });

  test("another accent is exact in GTK, per mode, white on its fill (CO-14), and named to the portal", () => {
    expect(gtkColors(false, "peach").accent_bg_color).toBe(accentTokens("peach", false).selection);
    expect(gtkColors(true, "peach").accent_bg_color).toBe(RISTRETTO.peach.deep.words);
    expect(gtkColors(false, "peach").accent_fg_color).toBe("#FFFFFF");
    const css = gtk4Colors(12, "peach");
    expect(css).toContain(`--accent-bg-color: ${accentTokens("peach", false).selection};`);
    expect(css).toContain(`--accent-bg-color: ${RISTRETTO.peach.deep.words};`);
    expect(css).toContain("--accent-fg-color: #FFFFFF;");
    expect([gnomeAccent("peach"), gnomeAccent("sapphire"), gnomeAccent("lavender")]).toEqual(["orange", "teal", "blue"]);
  });

  test("Control Center's on tile takes the accent and white words", () => {
    const pink = controlPalette(false, "pink");
    expect(pink.on).toBe(RISTRETTO.pink.deep.words);
    expect(pink.onInk).toBe("#FFFFFF");
    expect(pink.surface).toBe(LIGHT_CONTROLS.surface);
  });
});
