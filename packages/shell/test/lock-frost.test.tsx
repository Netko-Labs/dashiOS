/**
 * The plate as the photo's own frost (D1254): over a photo that fills the screen and fails the clock, the photo itself
 * blurred under a light tint, feathered wide, drawn by the host from an SVG the lock writes; floored on the photo as
 * the frost shows it, so it is lighter than the wash it replaces. A wash where the frost can't be.
 */

import { describe, expect, test } from "bun:test";
import { LOCK_CLOCK, LOCK_SCREEN } from "@dashios/ui";
import { type NativeTransport, render } from "@mirinjs/metal";
import { connectClockPreview, LockClockPreview } from "../src/lock/index.ts";
import { clockGlass, type Still } from "../src/lock/lib/clock-colour.ts";
import { ClockColours } from "../src/lock/lib/colours.ts";
import { frostedStill, frostMarkup, plateBox } from "../src/lock/lib/frost.ts";
import { renderLock } from "./support/lock.tsx";
import { settle, until } from "./support/time.ts";

const BOX = { left: 0.35, top: 0.09, width: 0.3, height: 0.23 };
const { plate } = LOCK_SCREEN.clockColour;

/** Light and dark interleaved every other pixel: a busy photo, as a forest by day or snow by night is. */
function busy(width = 96, height = 60): Still {
  const rgb = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) rgb.set((x + y) % 2 === 0 ? [12, 30, 18] : [235, 240, 245], 3 * (y * width + x));
  return { width, height, rgb };
}

describe("the frost behind the clock", () => {
  test("the still as the frost shows it: a busy photo blurred into its middle tone", () => {
    const blurred = frostedStill(busy(), 1.75);
    const middle = 3 * (30 * 96 + 48);
    expect(blurred.rgb[middle]).toBeGreaterThan(100);
    expect(blurred.rgb[middle]).toBeLessThan(200);
    expect(Math.abs((blurred.rgb[middle] ?? 0) - (blurred.rgb[middle + 3] ?? 0))).toBeLessThan(6);
  });

  test("on a busy photo the frost holds the clock at a lighter tint than the wash, by day and by night", () => {
    for (const mode of ["light", "dark"] as const) {
      const wash = clockGlass(busy(), mode, BOX);
      const frost = clockGlass(busy(), mode, BOX, frostedStill(busy(), 1.75));
      expect([wash.frost, frost.frost]).toEqual([false, true]);
      expect((plate.frost.steps as readonly number[]).includes(frost.plate)).toBe(true);
      expect(frost.plate).toBeLessThan(wash.plate);
    }
  });

  test("a calm photo gets no plate, frost or wash", () => {
    const calm: Still = { width: 96, height: 60, rgb: new Uint8Array(96 * 60 * 3).fill(215) };
    const glass = clockGlass(calm, "light", BOX, frostedStill(calm, 1.75));
    expect([glass.plate, glass.frost]).toEqual([0, false]);
  });

  test("its SVG: the photo placed as it fills the screen, blurred as the lock's paper glass, dimmed by night, tinted, feathered wide", () => {
    const box = plateBox(400, 160, 64, 1097);
    expect(box.width).toBeCloseTo(400 + 2 * (plate.room.x + 5 * plate.feather));
    const markup = frostMarkup({
      photo: "/home/alexk/Pictures/Lake & Hills.jpg",
      screen: { width: 1097, height: 686 },
      box,
      dim: 0.2,
      tint: { colour: LOCK_CLOCK.solid.black, alpha: 0.16 },
    });
    expect(markup).toContain('href="/home/alexk/Pictures/Lake &amp; Hills.jpg"');
    expect(markup).toContain('preserveAspectRatio="xMidYMid slice"');
    expect(markup).toContain(`x="${Math.round(-box.left * 10) / 10}"`);
    expect(markup).toContain(`<feGaussianBlur stdDeviation="${plate.frost.blur}"/><feColorMatrix type="saturate" values="${plate.frost.saturation}"/>`);
    expect(markup).toContain(`<feGaussianBlur stdDeviation="${plate.feather}"/>`);
    expect(markup).toContain('fill-opacity="0.2"');
    expect(markup).toContain(`fill="${LOCK_CLOCK.solid.black}" fill-opacity="0.16"`);
    // By day, nothing dims it, and a frost that needs no tint has none.
    const day = frostMarkup({ photo: "/p.jpg", screen: { width: 1097, height: 686 }, box, dim: 0, tint: { colour: LOCK_CLOCK.solid.milk, alpha: 0 } });
    expect(day).not.toContain("fill-opacity");
  });
});

describe("the lock writes its frost once, and the preview draws it", () => {
  /** The tree drawn, and the last frame sent to the host. */
  function mount(node: Parameters<typeof render>[0]) {
    let frame = "";
    const transport: NativeTransport = { send: (sent) => void (frame = sent), onEvent() {}, onClose() {}, simulate() {}, close() {} };
    return { root: render(node, transport), frame: () => frame };
  }

  test("a photo that fills the screen and fails the clock gets its frost; the preview lays it where the lock does", async () => {
    const written: string[] = [];
    const colours = new ClockColours(
      () => ({ still: { image: "/photo.jpg" }, photo: true, fills: true }),
      async (_source, width, height) => busy(width, height).rgb,
      async (markup) => {
        written.push(markup);
        return "/run/frost.svg";
      },
    );
    connectClockPreview(colours);
    try {
      const { root, frame } = mount(<LockClockPreview screen={{ width: 1097, height: 686 }} scale={0.25} time="12:39" />);
      await until(async () => {
        await settle();
        return root.nodeId("lock-clock-frost") !== undefined;
      }, "the frost");
      expect(frame()).toContain("/run/frost.svg");
      expect(written).toHaveLength(1);
      expect(written[0]).toContain('href="/photo.jpg"');
      root.unmount();
    } finally {
      connectClockPreview(null);
    }
  });

  test("the lock lays its frost under the date and the clock, so it never covers their words", async () => {
    const colours = new ClockColours(
      () => ({ still: { image: "/photo.jpg" }, photo: true, fills: true }),
      async (_source, width, height) => busy(width, height).rgb,
      async () => "/run/frost.svg",
    );
    const run = await renderLock({ look: { photo: true }, colours });
    try {
      await until(async () => {
        await settle();
        return run.root.nodeId("lock-clock-frost") !== undefined;
      }, "the frost");
      // The host is sent the whole tree, children in the order they are drawn: the frost first.
      const tree = run.last();
      const at = (testID: string): number => tree.indexOf(`"id":"${run.root.nodeId(testID) ?? "none"}"`);
      expect(at("lock-clock-frost")).toBeGreaterThan(-1);
      expect([at("lock-clock-frost") < at("lock-breath-date"), at("lock-clock-frost") < at("lock-clock")]).toEqual([true, true]);
    } finally {
      run.unmount();
    }
  });

  test("a frost that can't be written, or a photo fitted to the screen, is a wash", async () => {
    for (const fills of [true, false]) {
      const colours = new ClockColours(
        () => ({ still: { image: "/photo.jpg" }, photo: true, fills }),
        async (_source, width, height) => busy(width, height).rgb,
        async () => null,
      );
      colours.for(1097, 686, "light");
      await until(async () => {
        await settle();
        return colours.getVersion() > 0;
      }, "the colours");
      const screen = colours.for(1097, 686, "light");
      expect([screen.frost, screen.glass.frost, screen.glass.plate > 0]).toEqual([null, false, true]);
    }
  });
});
