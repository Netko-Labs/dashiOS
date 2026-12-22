import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ICON_EDGE } from "@dashios/ui";
import { liftOf, toneLuminance } from "../src/dock/lib/lift.tsx";
import { iconFile } from "../src/shared/icons/files.ts";
import { edgeUnits, iconSvg } from "../src/shared/icons/pictures.ts";
import { dashicon } from "../src/shared/icons/set.ts";
import type { Dashicon } from "../src/shared/icons/types.ts";

const must = (key: string): Dashicon => {
  const icon = dashicon(key);
  if (!icon) throw new Error(`no ${key}`);
  return icon;
};

/** The edge's stroke in a picture: its width, or null when there is none. */
const edgeOf = (svg: string): number | null => {
  const match = new RegExp(`stroke="#FFFFFF" stroke-opacity="${ICON_EDGE.dark.alpha}" stroke-width="([\\d.]+)"`).exec(svg);
  return match ? Number(match[1]) : null;
};

describe("the icon's edge by night (IC-10)", () => {
  test("one device pixel at 1×, 1.75× and 2×, whatever the tile's size: twice that stroked, its outer half cut", () => {
    const terminal = must("terminal");
    for (const scale of [1, 1.75, 2]) {
      for (const size of [28, 44, 104]) {
        const svg = iconSvg(terminal, { mode: "dark", host: "solid", size, deviceSide: size * scale });
        // The squircle spans 896 units over `size × scale` device pixels: one pixel is 896 / (size × scale) units.
        expect(edgeOf(svg)).toBeCloseTo((2 * 896 * ICON_EDGE.devicePx) / (size * scale), 2);
        // Inside the tile's clip, over the object: the line is the last thing the clip holds.
        expect(svg).toMatch(/<g clip-path="url\(#terminal-dark-v2-tc\)">.*stroke-opacity="0\.22"[^>]*\/><\/g>/);
      }
    }
  });

  test("the 32 and 16 drawings and the taskbar's picture get it on their own grids", () => {
    const welcome = must("setup");
    expect(edgeOf(iconSvg(welcome, { mode: "dark", host: "solid", size: 16, deviceSide: 28 }))).toBeCloseTo((2 * 28) / 28, 3);
    expect(edgeOf(iconSvg(welcome, { mode: "dark", host: "solid", size: 10, deviceSide: 17.5 }))).toBeCloseTo((2 * 14) / 17.5, 3);
    expect(edgeOf(iconSvg(welcome, { mode: "dark", host: "bare", size: 24, deviceSide: 42 }))).toBeCloseTo((2 * 896) / 42, 2);
  });

  test("by day, or with no side known, there is none; it is an even seam, not light", () => {
    const opencode = must("opencode");
    expect(edgeOf(iconSvg(opencode, { mode: "light", host: "solid", size: 44, deviceSide: 77 }))).toBeNull();
    expect(edgeOf(iconSvg(opencode, { mode: "dark", host: "solid", size: 44 }))).toBeNull();
    expect(edgeUnits("tile", { mode: "dark", deviceSide: 0 })).toBe(0);
    const night = iconSvg(opencode, { mode: "dark", host: "solid", size: 44, deviceSide: 77 });
    expect(night).not.toMatch(/filter|feGaussianBlur|glow/);
    // One flat colour: no gradient along it.
    expect(night).toMatch(/<path d="[^"]+" fill="none" stroke="#FFFFFF"/);
  });

  test("each side it is shown at is its own file; by day the side doesn't name one", () => {
    const cache = mkdtempSync(join(tmpdir(), "dashi-edge-"));
    try {
      const at = (mode: "light" | "dark", deviceSide: number) => iconFile("installer", { mode, host: "dock", size: 62, deviceSide }, cache);
      expect(at("dark", 77)).not.toBe(at("dark", 88));
      expect(at("dark", 77)).toContain("-e77");
      expect(at("light", 77)).toBe(at("light", 88));
    } finally {
      rmSync(cache, { recursive: true, force: true });
    }
  });
});

describe("the Dock lifts over near black (DK-7)", () => {
  test("all over black, none over a wallpaper or a lit window, and never by day", () => {
    expect(liftOf("#000000", true)).toBe(1);
    expect(liftOf("#101010", true)).toBe(1);
    expect(liftOf("#3a2f5c", true)).toBe(0);
    expect(liftOf("#808080", true)).toBe(0);
    expect(liftOf("#000000", false)).toBe(0);
    expect(liftOf(null, true)).toBe(0);
    expect(liftOf("black", true)).toBe(0);
  });

  test("it eases between the two thresholds, never past them", () => {
    const steps = ["#141414", "#181818", "#1c1c1c", "#202020", "#242424"].map((tone) => liftOf(tone, true));
    for (const [i, lift] of steps.entries()) {
      expect(lift).toBeGreaterThanOrEqual(0);
      expect(lift).toBeLessThanOrEqual(1);
      if (i > 0) expect(lift).toBeLessThanOrEqual(steps[i - 1] ?? 1);
    }
    expect(steps[0]).toBeGreaterThan(steps.at(-1) ?? 1);
    expect(toneLuminance("#ffffff")).toBeCloseTo(1, 5);
  });
});
