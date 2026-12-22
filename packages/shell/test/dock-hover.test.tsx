/**
 * The Dock's hover (DK-2, DK-6; decisions.md D1414 to D1416): the icon last under the pointer stays the one between
 * two icons, so the row never shrinks back on the way; the row eases between looks at 60 Hz, never past its target;
 * and one picture serves an icon at every size it is drawn, so magnification never asks the host for another file.
 */

import { afterEach, describe, expect, test } from "bun:test";
import { GLASS } from "@dashios/ui";
import { type NativeRoot, render } from "@mirinjs/metal";
import { type Hovered, hoverKey, hoverPanel, NO_HOVER, shownHover } from "../src/dock/lib/hover.ts";
import { DockIcon } from "../src/dock/lib/icon.tsx";
import { easedScales, lookOf, MAGNIFY_MS, magnified, magnifiedSize, pictureSide, targetScales } from "../src/dock/lib/magnify.ts";
import { iconPath } from "../src/shared/apps/index.ts";
import { DOCK } from "../src/theme.ts";
import { fakeHost } from "./support/editor-view.ts";
import { settle } from "./support/time.ts";

const { peak, neighbour, lift } = GLASS.dock.magnify;
const key = (name: string, index: number): Hovered => ({ key: name, index, name, bounds: null });

describe("which icon is under the pointer (hover.ts)", () => {
  test("from one icon to the next, by the gap or not, there is always one: never none on the way", () => {
    let state = hoverPanel(NO_HOVER, true);
    state = hoverKey(state, "a", key("a", 0));
    // Leave first, then the next one: the gap between them keeps the first.
    state = hoverKey(state, "a", null);
    expect(shownHover(state)?.key).toBe("a");
    state = hoverKey(state, "b", key("b", 1));
    expect(shownHover(state)?.key).toBe("b");
    // The next one first, then the leave: the leave of the one before changes nothing.
    state = hoverKey(state, "c", key("c", 2));
    state = hoverKey(state, "b", null);
    expect(shownHover(state)?.key).toBe("c");
  });

  test("off the panel and every icon, none; a magnified icon above the panel still holds it", () => {
    let state = hoverKey(hoverPanel(NO_HOVER, true), "a", key("a", 0));
    // Up onto the icon's lifted part, above the panel's glass.
    state = hoverPanel(state, false);
    expect(shownHover(state)?.key).toBe("a");
    state = hoverKey(state, "a", null);
    expect(shownHover(state)).toBeNull();
    // Down off the Dock: the icon, then the glass.
    state = hoverKey(hoverPanel(NO_HOVER, true), "b", key("b", 1));
    state = hoverPanel(hoverKey(state, "b", null), false);
    expect(shownHover(state)).toBeNull();
    // Back onto the glass beside the icons: nothing from before comes back.
    expect(shownHover(hoverPanel(state, true))).toBeNull();
  });
});

describe("magnification's maths (magnify.ts)", () => {
  test("its amounts are as they were: the peak, a step each side, lifted in step", () => {
    expect(targetScales(5, 2)).toEqual([1, neighbour, peak, neighbour, 1]);
    expect(lookOf(peak)).toEqual({ scale: peak, lift });
    expect(lookOf(neighbour)).toEqual(magnified(1, 2));
    expect(targetScales(3, null)).toEqual([1, 1, 1]);
  });

  test("an ease is 60 Hz steps that never go past the target, and end on it", () => {
    const from = targetScales(4, 1);
    const to = targetScales(4, 2);
    const steps = Math.ceil(MAGNIFY_MS / 16);
    expect(steps).toBeGreaterThanOrEqual(7);
    let before = from;
    for (let i = 1; i <= steps; i++) {
      const now = easedScales(from, to, (i * 16) / MAGNIFY_MS);
      now.forEach((scale, index) => {
        const [low, high] = [Math.min(from[index] ?? 1, to[index] ?? 1), Math.max(from[index] ?? 1, to[index] ?? 1)];
        expect(scale).toBeGreaterThanOrEqual(low);
        expect(scale).toBeLessThanOrEqual(high);
        // Each step goes the same way as the last: no jitter, no overshoot.
        expect(Math.sign(scale - (before[index] ?? 1)) * Math.sign((to[index] ?? 1) - (from[index] ?? 1))).toBeGreaterThanOrEqual(0);
      });
      before = now;
    }
    expect(easedScales(from, to, 1)).toEqual(to);
  });

  test("a new target mid-way starts from where the row is drawn, not from rest", () => {
    const mid = easedScales(targetScales(4, 1), targetScales(4, 2), 0.5);
    const next = easedScales(mid, targetScales(4, 3), 0.05);
    for (const [index, scale] of next.entries()) expect(Math.abs(scale - (mid[index] ?? 1))).toBeLessThan(0.05);
    // An icon new to the row starts at rest.
    expect(easedScales([peak], [peak, peak], 0)).toEqual([peak, 1]);
  });
});

describe("one picture for every size (D1414)", () => {
  let root: NativeRoot | null = null;
  afterEach(() => {
    root?.unmount();
    root = null;
  });

  test("a Dock icon at every size on its way from rest to the peak is drawn from one file, sized as it is drawn", async () => {
    expect(pictureSide(DOCK.icon)).toBe(magnifiedSize(DOCK.icon, lookOf(peak)));
    const sources = new Set<string>();
    const sides = new Set<number>();
    for (const scale of [1, 1.07, neighbour, 1.3, peak]) {
      const host = fakeHost();
      root?.unmount();
      root = render(
        <DockIcon label="Files" icon={iconPath("files")} running onPress={() => {}} magnified={lookOf(scale)} testID="dock-Files" />,
        host.transport,
      );
      await settle();
      const image = /"type":"image","props":\{[^}]*"src":"([^"]+)"[^}]*\}/.exec(host.trees.at(-1) ?? "");
      sources.add(image?.[1] ?? "none");
      sides.add(Number(/"width":([\d.]+)/.exec(image?.[0] ?? "")?.[1]));
    }
    expect(sides.size).toBe(5);
    expect(sources.size).toBe(1);
  });
});
