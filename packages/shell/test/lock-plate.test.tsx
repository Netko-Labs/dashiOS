/**
 * A clock you can read over any photo (D1163): where the clock's glass can't hold its floor on a busy photo, a
 * feathered plate gathers behind it, only as strong as the floor needs; calm photos and Dashi's own get none. Settings'
 * picture of the lock draws the same clock and plate. And an untitled track is named by its file, never a host.
 */

import { describe, expect, test } from "bun:test";
import { LOCK_CLOCK, LOCK_SCREEN } from "@dashios/ui";
import { type NativeTransport, render } from "@mirinjs/metal";
import { connectClockPreview, LockClockPreview } from "../src/lock/index.ts";
import { clockGlass, plateFor, type Still, washed, worstRatio } from "../src/lock/lib/clock-colour.ts";
import { ClockColours } from "../src/lock/lib/colours.ts";
import { plateBox } from "../src/lock/lib/frost.ts";
import { plateMarkup } from "../src/lock/lib/plate.tsx";
import { trackTitle } from "../src/widgets/lib/sources/track-title.ts";
import { settle, until } from "./support/time.ts";

const BOX = { left: 0.35, top: 0.09, width: 0.3, height: 0.23 };
const { plate } = LOCK_SCREEN.clockColour;

/** A still in rows: `rows` colours stacked from the top, each band as tall as the still over their count, 96 × 60. */
function striped(rows: readonly [number, number, number][], width = 96, height = 60): Still {
  const rgb = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) rgb.set(rows[Math.floor((y * rows.length) / height) % rows.length] ?? [0, 0, 0], 3 * (y * width + x));
  return { width, height, rgb };
}

/** Light and dark interleaved every other pixel row: a busy photo, as a forest by day or snow by night is. */
function busy(width = 96, height = 60): Still {
  const rgb = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) rgb.set((x + y) % 2 === 0 ? [12, 30, 18] : [235, 240, 245], 3 * (y * width + x));
  return { width, height, rgb };
}

describe("the plate behind the clock", () => {
  test("a calm photo and a plain colour get none: the glass holds its floor alone", () => {
    // Calm for the mode: a pale sky behind the day's deep clock, a night sky behind the night's pale one.
    expect(clockGlass(striped([[200, 210, 230]]), "light", BOX).plate).toBe(0);
    expect(clockGlass(striped([[20, 26, 40]]), "dark", BOX).plate).toBe(0);
    for (const mode of ["light", "dark"] as const) expect(clockGlass(null, mode, BOX).plate).toBe(0);
  });

  test("a photo light where the night's clock is pale is busy for it: by night it gets the black plate", () => {
    expect(clockGlass(striped([[200, 210, 230]]), "dark", BOX).plate).toBeGreaterThan(0);
  });

  test("a busy photo gets one, the weakest step that lets every band hold 3:1 + 0.3 on the photo seen through it", () => {
    for (const mode of ["light", "dark"] as const) {
      const glass = clockGlass(busy(), mode, BOX);
      expect((plate.steps as readonly number[]).includes(glass.plate)).toBe(true);
      expect(glass.plate).toBeGreaterThan(0);
    }
  });

  test("plateFor: none where the floor holds, else the first step that holds, with its shift", () => {
    const band = { L: 0.55, C: 0.15, H: 302 };
    const calm: [number, number][] = [[0.8, 0.85]];
    expect(plateFor([band], calm, "light").plate).toBe(0);
    // No one lightness holds 3.3:1 on both of these: near black and a mid grey.
    const wild: [number, number][] = [[0.004, 0.45]];
    const { plate: strength, shift } = plateFor([band], wild, "light");
    expect(strength).toBeGreaterThan(0);
    const milk = 0.91;
    expect(worstRatio([band], [washed(wild[0] ?? [0, 1], strength, milk)], shift)).toBeGreaterThanOrEqual(LOCK_SCREEN.clockColour.ratio - 0.05);
  });

  test("washed grounds take the worse of a blend in light and in sRGB's encoding, so the floor holds either way", () => {
    const [low, high] = washed([0.01, 0.9], 0.8, 0.92);
    expect(low).toBeGreaterThan(0.5);
    expect(high).toBeLessThanOrEqual(0.92);
    expect(washed([0.5, 0.5], 0, 1)).toEqual([0.5, 0.5]);
  });

  test("its markup is a pill blurred σ feather, inset 3σ from a canvas grown 5σ and its room past the figures", () => {
    const box = plateBox(400, 160, 64, 1097);
    expect(box.width).toBeCloseTo(400 + 2 * (plate.room.x + 5 * plate.feather));
    expect(box.left).toBeCloseTo((1097 - box.width) / 2);
    expect(box.top).toBeCloseTo(64 - plate.room.y - 5 * plate.feather);
    const markup = plateMarkup(box.width, box.height);
    expect(markup).toContain(`<feGaussianBlur stdDeviation="${plate.feather}"/>`);
    expect(markup).toContain(`x="${3 * plate.feather}"`);
    expect(markup).not.toMatch(/#[0-9a-f]{3,8}/i);
  });
});

describe("Settings' picture of the lock tells the truth", () => {
  /** The tree drawn, and the last frame sent to the host. */
  function mount(node: Parameters<typeof render>[0]) {
    let frame = "";
    const transport: NativeTransport = { send: (sent) => void (frame = sent), onEvent() {}, onClose() {}, simulate() {}, close() {} };
    return { root: render(node, transport), frame: () => frame };
  }

  test("its clock is the lock's own glass and plate, read by the lock's reader for the laptop's screen", async () => {
    const colours = new ClockColours(
      () => ({ still: { image: "/photo.jpg" }, photo: true }),
      async (_source, width, height) => busy(width, height).rgb,
    );
    connectClockPreview(colours);
    try {
      const { root, frame } = mount(<LockClockPreview screen={{ width: 1097, height: 686 }} scale={0.25} time="12:39" />);
      await until(async () => {
        await settle();
        return root.nodeId("lock-clock-plate") !== undefined;
      }, "the plate");
      expect(frame()).toContain(LOCK_CLOCK.solid.milk);
      root.unmount();
    } finally {
      connectClockPreview(null);
    }
    // Unconnected (a test, a picture of a pane): mauve's glass, no plate, nothing read.
    const { root } = mount(<LockClockPreview screen={{ width: 1097, height: 686 }} scale={0.25} time="12:39" />);
    await settle();
    expect([root.nodeId("lock-clock") !== undefined, root.nodeId("lock-clock-plate")]).toEqual([true, undefined]);
    root.unmount();
  });
});

describe("an untitled track's name", () => {
  test("a title that is only where the track is shows as its file's name, never a host and a port", () => {
    expect(trackTitle("127.0.0.1:8765/Slow%20Tide.wav")).toBe("Slow Tide.wav");
    expect(trackTitle("127.0.0.1:8765/Slow Tide.wav")).toBe("Slow Tide.wav");
    expect(trackTitle("file:///home/alexk/Music/Slow%20Tide.wav")).toBe("Slow Tide.wav");
    expect(trackTitle("https://example.com/music/song.mp3?t=4")).toBe("song.mp3");
    expect(trackTitle("localhost:3000/a/track%2001.flac")).toBe("track 01.flac");
  });

  test("a real title is kept as it is, slashes and dots included", () => {
    for (const title of ["Slow Tide", "AC/DC – Back in Black", "Mr.Brightside/Remix", "Ode to Joy: 4th mvt"]) expect(trackTitle(title)).toBe(title);
  });
});
