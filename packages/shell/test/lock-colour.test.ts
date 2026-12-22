/** The clock's glass takes the wallpaper's colour (LK-2, D987), and the still it reads (still.ts). */

import { describe, expect, test } from "bun:test";
import { hexToOklch } from "@dashios/ui";
import { clockGlass, dimmed, floored, gaussian, glassColour, type Still } from "../src/lock/lib/clock-colour.ts";
import { lockWallpaper } from "../src/lock/lib/look.ts";
import { stillCommand, stillSize } from "../src/lock/lib/still.ts";

/** A still of one colour, or of two: `left` on the left half, `right` on the right. */
function still(left: [number, number, number], right: [number, number, number] = left, width = 96, height = 60): Still {
  const rgb = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) rgb.set(x < width / 2 ? left : right, 3 * (y * width + x));
  return { width, height, rgb };
}

const BOX = { left: 0.35, top: 0.09, width: 0.3, height: 0.23 };
const hue = (hex: string): number => hexToOklch(hex).H;

describe("the clock's colour", () => {
  test("a wallpaper with no colour gives mauve's hue, at the mode's lightness, lighter at the top than the foot", () => {
    for (const mode of ["light", "dark"] as const) {
      const glass = clockGlass(still(mode === "light" ? [245, 244, 240] : [8, 8, 10]), mode, BOX);
      const top = hexToOklch(glass.cells[0]?.[0] ?? "");
      const foot = hexToOklch(glass.cells[9]?.[0] ?? "");
      expect(Math.abs(top.H - 302)).toBeLessThan(6);
      expect(top.L).toBeGreaterThan(foot.L);
    }
    // No still read at all: mauve too.
    expect(Math.abs(hue(clockGlass(null, "dark", BOX).middle) - 302)).toBeLessThan(6);
  });

  test("it takes the hue round it: a pink wallpaper gives a pink clock; by day a mid tone, by night a light pastel", () => {
    const day = hexToOklch(clockGlass(still([240, 120, 210]), "light", BOX).middle);
    const night = hexToOklch(clockGlass(still([90, 20, 70]), "dark", BOX).middle);
    expect(Math.abs(day.H - hexToOklch("#F078D2").H)).toBeLessThan(12);
    expect(day.L).toBeLessThan(0.62);
    expect(night.L).toBeGreaterThan(0.8);
  });

  test("one colour a band, the hue round the clock's middle: a blue wallpaper gives a blue clock, the same across", () => {
    const glass = clockGlass(still([60, 110, 240]), "dark", BOX);
    expect(glass.cells.every((band) => band.length === 1)).toBe(true);
    expect(Math.abs(hue(glass.middle) - hue("#3C6EF0"))).toBeLessThan(15);
  });

  test("every cell holds 3:1 + 0.3 on the wallpaper under it: by day it darkens on a mid grey", () => {
    const grey = still([150, 150, 150]);
    const cell = clockGlass(grey, "light", BOX).cells[0]?.[0] ?? "";
    const Y = (hex: string) => {
      const n = Number.parseInt(hex.slice(1), 16);
      const c = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
      return 0.2126 * c((n >> 16) & 255) + 0.7152 * c((n >> 8) & 255) + 0.0722 * c(n & 255);
    };
    const ground = Y("#969696");
    const ratio = (Math.max(Y(cell), ground) + 0.05) / (Math.min(Y(cell), ground) + 0.05);
    expect(ratio).toBeGreaterThanOrEqual(3.3);
  });

  test("the floor walks a colour darker by day until it holds on both grounds", () => {
    const walked = floored(glassColour(0, 0, 0, 0, "light"), [0.25, 0.3], "light");
    expect(hexToOklch(walked).L).toBeLessThan(0.55);
  });

  test("by night over a white photo the clock goes dark instead: the photo decides, the mode breaks ties", () => {
    const glass = clockGlass(still([250, 250, 250]), "dark", BOX);
    expect(hexToOklch(glass.middle).L).toBeLessThan(0.7);
  });

  test("a Gaussian keeps what it blurs: a flat field stays flat", () => {
    const flat = new Float64Array(96 * 60).fill(0.5);
    for (const value of gaussian(flat, 96, 60, 5.76)) expect(value).toBeCloseTo(0.5, 6);
  });

  test("a person's photo is dimmed a fifth by night", () => {
    expect([...dimmed(still([200, 100, 50]), 0.8).rgb.slice(0, 3)]).toEqual([160, 80, 40]);
  });
});

describe("the still", () => {
  test("96 wide, as tall as the screen's shape", () => {
    expect(stillSize(1097, 686)).toEqual({ width: 96, height: 60 });
    expect(stillSize(2560, 1440)).toEqual({ width: 96, height: 54 });
  });

  test("ImageMagick for a picture, cropped as the wallpaper fills the screen; FFmpeg for a video's first frame", () => {
    expect(stillCommand({ image: "/w/tidepool.png" }, 96, 60)).toEqual([
      "magick",
      "/w/tidepool.png[0]",
      "-filter",
      "Box",
      "-resize",
      "96x60^",
      "-gravity",
      "center",
      "-extent",
      "96x60",
      "-depth",
      "8",
      "rgb:-",
    ]);
    expect(stillCommand({ video: "/v/sea.mp4" }, 96, 54)[0]).toBe("ffmpeg");
  });

  test("the lock samples one print in both appearances and accounts for personal photo dimming", () => {
    const image = (data: Parameters<typeof lockWallpaper>[0], dark: boolean): string | null => {
      const { still } = lockWallpaper(data, dark);
      return "image" in still ? still.image : null;
    };
    expect(lockWallpaper({}, true)).toEqual(lockWallpaper({}, false));
    expect(image({}, true)).toEndWith("/tidepool.still.webp");
    expect(image({ wallpaper: { path: "cloud-ferry" } }, false)).toEndWith("/cloud-ferry.still.webp");
    // Show on the lock screen off: the lock shows Tidepool, never the person's photo.
    expect(lockWallpaper({ wallpaper: { path: "/home/alexk/Pictures/sea.jpg", lockScreen: false } }, true)).toMatchObject({ photo: false, dim: false });
    expect(lockWallpaper({ wallpaper: { path: "/home/alexk/Pictures/sea.jpg" } }, true)).toEqual({
      still: { image: "/home/alexk/Pictures/sea.jpg" },
      photo: true,
      dim: true,
      // It fills the screen (the default), so its frost can lie where it is (D1254); fitted, it can't.
      fills: true,
    });
    expect(lockWallpaper({ wallpaper: { path: "/home/alexk/Pictures/sea.jpg", mode: "fit" } }, true).fills).toBe(false);
    expect(lockWallpaper({ wallpaper: { path: "/home/alexk/Pictures/sea.jpg" } }, false).dim).toBe(false);
    expect(lockWallpaper({ wallpaper: { path: "/home/alexk/Pictures/sea.jpg", follow: false } }, true).dim).toBe(false);
    expect(lockWallpaper({ wallpaper: { kind: "video", video: "/home/alexk/Videos/rain.mp4" } }, true).still).toEqual({ video: "/home/alexk/Videos/rain.mp4" });
  });
});
