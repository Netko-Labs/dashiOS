import { describe, expect, test } from "bun:test";
import { contrastRatio, GLASS, RISTRETTO_NEUTRALS } from "@dashios/ui";
import { CONTRAST_HAIRLINE, GlassSync, glassMode, glassStyle, hairlineOf, withAlpha } from "../src/glass-style.ts";
import { settle } from "./support/time.ts";

const LIGHT = { dark: false, reduceTransparency: false, batterySaver: false, lighterOnSaver: true, tintGlass: true };

describe("glass-style: Frost's numbers, as the compositor takes them", () => {
  test("each level takes its blur, saturation, tint at its least α and solid twin, per mode", () => {
    const light = glassStyle(LIGHT);
    expect(light.levels.thin).toEqual({ blur: 18, saturation: 1.8, tint: withAlpha(GLASS.levels.thin.light.tint, 0.44), solid: GLASS.levels.thin.light.solid });
    expect(light.levels.regular.tint.endsWith("9E")).toBe(true);
    const dark = glassStyle({ ...LIGHT, dark: true });
    expect(dark.levels.thick.tint).toBe(withAlpha(GLASS.levels.thick.dark.tint, GLASS.levels.thick.dark.least));
    // The veil is the lock's sheet: σ 30, saturation 2.0, milk 0.62 by day and true black 0.50 by night, and solid
    // milk or black under Reduce Transparency (LK-4, LK-12).
    expect(light.levels.veil).toMatchObject({ blur: 30, saturation: 2, tint: withAlpha(GLASS.veil.light.tint, 0.62), solid: GLASS.veil.light.solid });
    expect(dark.levels.veil).toMatchObject({ tint: "#00000080", solid: "#000000" });
    // The veil's floor reads the hardest ground round each pixel (D822); the others' read the pixel.
    expect(light.levels.veil.reach).toBe(GLASS.veil.floorReach);
    expect(light.levels.regular.reach).toBeUndefined();
    expect(dark.hairline.color).toBe(withAlpha("#000000", 0.5));
    expect(light.floor.ratio).toBeCloseTo(4.65);
    // The floor's ink is Ristretto's sub, the weakest words on glass (GL-1, D838): dark in Light, light in Dark.
    expect([light.floor.ink, dark.floor.ink]).toEqual([RISTRETTO_NEUTRALS.light.sub, RISTRETTO_NEUTRALS.dark.sub]);
    expect(light.depth).toBe(2);
    expect(light.apps).toBe("regular");
  });

  test("no pane has a rim, in any mode: it goes 0 wide and clear, and the keel stays black (D1380, D1381)", () => {
    const none = { width: 0, top: "#FFFFFF00", middle: "#FFFFFF00", bottom: "#FFFFFF00" };
    for (const dark of [false, true]) {
      for (const also of [{}, { increaseContrast: true }, { locked: true }, { reduceTransparency: true }, { batterySaver: true }]) {
        expect(glassStyle({ ...LIGHT, dark, ...also }).rim).toEqual(none);
      }
      expect(glassStyle({ ...LIGHT, dark }).hairline.color.slice(0, 7)).toBe("#000000");
    }
  });

  test("Reduce Transparency is solid, battery saver the wallpaper only; Reduce Transparency wins", () => {
    const on = { lighterOnSaver: true };
    expect(glassMode({ ...on, reduceTransparency: false, batterySaver: false })).toBe("frosted");
    expect(glassMode({ ...on, reduceTransparency: false, batterySaver: true })).toBe("xray");
    expect(glassMode({ ...on, reduceTransparency: true, batterySaver: true })).toBe("solid");
  });

  test("Lighter glass on battery saver off keeps glass frosted on battery saver (GL-3, D729)", () => {
    expect(glassMode({ reduceTransparency: false, batterySaver: true, lighterOnSaver: false })).toBe("frosted");
    expect(glassStyle({ ...LIGHT, batterySaver: true, lighterOnSaver: false }).mode).toBe("frosted");
  });

  test("Tint glass with the wallpaper off: every level's saturation is 1, the rest unchanged (GL-4)", () => {
    const tinted = glassStyle(LIGHT);
    const gray = glassStyle({ ...LIGHT, tintGlass: false });
    for (const level of ["thin", "regular", "thick", "paper", "veil"] as const) {
      expect(gray.levels[level].saturation).toBe(1);
      expect(gray.levels[level].blur).toBe(tinted.levels[level].blur);
      expect(gray.levels[level].tint).toBe(tinted.levels[level].tint);
    }
    expect(tinted.levels.regular.saturation).toBe(GLASS.levels.regular.saturation);
  });

  test("while the lock is up it wears its own: plates, the live card and beads in place of paper, regular and thin (D982)", () => {
    const locked = glassStyle({ ...LIGHT, locked: true });
    expect(locked.levels.paper).toEqual({
      blur: 20,
      saturation: 1.6,
      tint: withAlpha(GLASS.locked.paper.light.tint, 0.35),
      solid: GLASS.locked.paper.light.solid,
    });
    expect(locked.levels.regular).toMatchObject({ blur: 30, saturation: 2 });
    expect(glassStyle({ ...LIGHT, dark: true, locked: true }).levels.thin.tint).toBe(withAlpha("#000000", 0.34));
    // Thick is no lock's, and the session's own come back with `locked` off.
    expect(locked.levels.thick).toEqual(glassStyle(LIGHT).levels.thick);
    expect(glassStyle({ ...LIGHT, locked: false }).levels.paper).toEqual(glassStyle(LIGHT).levels.paper);
  });

  test("α as two hex digits", () => {
    expect(withAlpha("#F6F6F8", 0.44)).toBe("#F6F6F870");
    expect(withAlpha("#F6F6F8", 2)).toBe("#F6F6F8FF");
    expect(withAlpha("#F6F6F8AA", 0)).toBe("#F6F6F800");
  });
});

describe("GlassSync", () => {
  const compositor = (frosted: boolean) => {
    const styles: unknown[] = [];
    const clients: unknown[] = [];
    return {
      styles,
      clients,
      glassStyle: async (params: unknown) => {
        styles.push(params);
        return { frosted };
      },
      glassClients: async (params: unknown) => {
        clients.push(params);
        return {};
      },
    };
  };

  test("nothing before Dark Mode is known, then each change once", async () => {
    const fake = compositor(true);
    const sync = new GlassSync(fake);
    sync.set({ reduceTransparency: false });
    expect(fake.styles).toHaveLength(0);
    sync.set({ dark: true });
    sync.set({ dark: true });
    expect(fake.styles).toHaveLength(1);
    sync.set({ batterySaver: true });
    expect(fake.styles).toMatchObject([{ mode: "frosted" }, { mode: "xray" }]);
    await settle();
    expect(sync.frosted).toBe(true);
  });

  test("a GPU that can't frost is known to the shell", async () => {
    const sync = new GlassSync(compositor(false));
    sync.set({ dark: false });
    await settle();
    expect(sync.frosted).toBe(false);
  });

  test("apps' glass is sent when it changes", () => {
    const fake = compositor(true);
    const sync = new GlassSync(fake);
    sync.setApps(true);
    sync.setApps(true);
    sync.setApps(false);
    expect(fake.clients).toEqual([
      { others: true, deny: [] },
      { others: false, deny: [] },
    ]);
  });
});

describe("glass-style: the floors the surfaces name (GL-5, D1003)", () => {
  test("a surface that names more than the sub gets its own floor, by night; by day a fill only helps", () => {
    const named = new Map([["dashi.popover", [{ colour: "sub" as const, as: "words" as const, onFill: true }]]]);
    const night = glassStyle({ ...LIGHT, dark: true }, named);
    expect(night.floors).toHaveLength(1);
    expect(night.floors?.[0]).toMatchObject({ namespace: "dashi.popover", ratio: 4.65 });
    // Its ink asks darker glass than the plain floor's.
    expect((night.floors?.[0]?.ink ?? "#ffffff") < night.floor.ink).toBe(true);
    expect(glassStyle(LIGHT, named).floors).toBeUndefined();
    expect(glassStyle({ ...LIGHT, dark: true }).floors).toBeUndefined();
  });

  test("GlassSync sends a surface's floor when it names one, and the plain floor back when it names nothing", async () => {
    const styles: { floors?: unknown[] }[] = [];
    const sync = new GlassSync({
      glassStyle: async (params) => {
        styles.push(params);
        return { frosted: true };
      },
      glassClients: async () => ({}),
    });
    sync.set({ dark: true });
    sync.name("dashi.popover", [{ colour: "red", as: "words" }]);
    sync.name("dashi.popover", [{ colour: "red", as: "words" }]);
    sync.name("dashi.popover", []);
    await settle();
    expect(styles.map((style) => style.floors?.length ?? 0)).toEqual([0, 1, 0]);
  });
});

describe("glass-style: Increase contrast (D1162)", () => {
  const inputs = { reduceTransparency: false, batterySaver: false, lighterOnSaver: true, tintGlass: true };

  test("every pane's hairline is 1 pt of the glass control edge, which holds 3:1 on white by day and on black by night", () => {
    for (const dark of [false, true]) {
      const plain = glassStyle({ ...inputs, dark });
      const raised = glassStyle({ ...inputs, dark, increaseContrast: true });
      expect(plain.hairline).toEqual({ width: GLASS.hairline.width, color: withAlpha("#000000", GLASS.hairline[dark ? "dark" : "light"]) });
      expect(raised.hairline).toEqual(hairlineOf(dark, true));
      expect(raised.hairline.width).toBe(CONTRAST_HAIRLINE.width);
      const behind = dark ? "#000000" : "#FFFFFF";
      expect(contrastRatio(flatten(raised.hairline.color, behind), behind)).toBeGreaterThanOrEqual(3);
      // Nothing else changes for people who don't ask.
      expect({ ...raised, hairline: plain.hairline }).toEqual(plain);
    }
  });

  test("GlassSync sends it again when the setting changes, and only then", async () => {
    const sent: string[] = [];
    const sync = new GlassSync({
      glassStyle: (style) => {
        sent.push(style.hairline.color);
        return Promise.resolve({ frosted: true });
      },
      glassClients: () => Promise.resolve({}),
    });
    sync.set({ dark: false });
    sync.set({ increaseContrast: true });
    sync.set({ increaseContrast: true });
    await settle();
    expect(sent).toEqual([hairlineOf(false, false).color, hairlineOf(false, true).color]);
  });
});

/** `#RRGGBBAA` laid on `ground` (`#RRGGBB`): the colour the eye sees. */
function flatten(hex: string, ground: string): string {
  const alpha = Number.parseInt(hex.slice(7, 9), 16) / 255;
  const channel = (at: number) => {
    const top = Number.parseInt(hex.slice(at, at + 2), 16);
    const under = Number.parseInt(ground.slice(at, at + 2), 16);
    return Math.round(top * alpha + under * (1 - alpha))
      .toString(16)
      .padStart(2, "0");
  };
  return `#${channel(1)}${channel(3)}${channel(5)}`;
}
