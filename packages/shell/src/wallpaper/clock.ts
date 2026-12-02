/**
 * The lock's clock takes the wallpaper's colour (design.html LK-*, decisions.md D848): a thick slab of glass catching
 * the colour round it. Only colour is gathered: each part of the picture adds its hue as much as it is colourful (a
 * milk table and black add nothing), near and far; the hue is that gathered colour's, its strength how much colour
 * is round, the lightness the mode's (by night a light, lit pastel; by day a mid tone that holds 3:1 on a white
 * table), lighter at the top of the figures than at their foot. A picture with no colour gives mauve's hue.
 *
 * The same arithmetic as the Mochi set's `lock/widgets/src/walls20.py` (`clock_field`), on the laptop's frame: the
 * clock's box is 64 to 225 points down a 686-point screen. Dashi's own wallpapers carry theirs, gathered when they
 * are made (wallpapers/generate.ts, `wallpapers.json`); a photo's is gathered from its pixels.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type Infer, maybe, obj, record, str } from "@dashi/shape";
import { hexToOklch, oklchToHex, RISTRETTO } from "@dashi/ui";
import { isPhotoPath } from "../shared/settings/index.ts";
import { lockChoice, lookFor, selectedRef, WALLPAPER_DIR, type WallpaperChoice } from "./catalog.ts";

/** The clock's colour at the top, the middle and the foot of its figures, as `#RRGGBB`. */
export interface ClockColours {
  top: string;
  middle: string;
  foot: string;
}

/** The field's grid, and how far it gathers colour (in grid cells). */
const GRID = { width: 96, height: 60, near: 96 * 0.06, far: 96 * 0.18 } as const;
/** The clock's box on the laptop's screen, as fractions of its height (64 and 161 points of 686). */
const CLOCK = { top: 64 / 686, height: 161 / 686 } as const;
/** Below this chroma a pixel adds no colour. */
const COLOURLESS = 0.035;

const FIELD = {
  dark: { L: 0.86, top: 0.05, foot: -0.055, cmin: 0.055, cmax: 0.14, wref: 0.05 },
  light: { L: 0.55, top: 0.045, foot: -0.035, cmin: 0.13, cmax: 0.2, wref: 0.05 },
} as const;

const toLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

function oklab(r: number, g: number, b: number): [number, number, number] {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** The picture averaged into the grid (as a box resize does, on the stored values), each cell's colour weight in OKLab. */
function weights(rgb: Uint8Array, width: number, height: number): Float64Array[] {
  const cells = GRID.width * GRID.height;
  const [A, B, W] = [new Float64Array(cells), new Float64Array(cells), new Float64Array(cells)];
  for (let gy = 0; gy < GRID.height; gy++) {
    const y0 = Math.floor((gy * height) / GRID.height);
    const y1 = Math.max(y0 + 1, Math.floor(((gy + 1) * height) / GRID.height));
    for (let gx = 0; gx < GRID.width; gx++) {
      const x0 = Math.floor((gx * width) / GRID.width);
      const x1 = Math.max(x0 + 1, Math.floor(((gx + 1) * width) / GRID.width));
      const sum = [0, 0, 0];
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) for (let c = 0; c < 3; c++) sum[c] = (sum[c] as number) + (rgb[(y * width + x) * 3 + c] as number);
      const n = (y1 - y0) * (x1 - x0) * 255;
      const [, a, b] = oklab(toLinear((sum[0] as number) / n), toLinear((sum[1] as number) / n), toLinear((sum[2] as number) / n));
      const chroma = Math.hypot(a, b);
      const w = Math.max(0, chroma - COLOURLESS);
      if (w <= 0) continue;
      const at = gy * GRID.width + gx;
      A[at] = (w * a) / chroma;
      B[at] = (w * b) / chroma;
      W[at] = w;
    }
  }
  return [A, B, W];
}

/** A separable Gaussian over the grid, edges clamped. */
function blur(field: Float64Array, sigma: number): Float64Array {
  const r = Math.max(1, Math.floor(3 * sigma));
  const kernel = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)));
  const total = kernel.reduce((a, b) => a + b, 0);
  const k = kernel.map((v) => v / total);
  const { width, height } = GRID;
  const pass = (src: Float64Array, horizontal: boolean): Float64Array => {
    const out = new Float64Array(src.length);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let acc = 0;
        for (let j = 0; j <= 2 * r; j++) {
          const xx = horizontal ? Math.min(width - 1, Math.max(0, x + j - r)) : x;
          const yy = horizontal ? y : Math.min(height - 1, Math.max(0, y + j - r));
          acc += (k[j] as number) * (src[yy * width + xx] as number);
        }
        out[y * width + x] = acc;
      }
    }
    return out;
  };
  return pass(pass(field, true), false);
}

/** A field's value at (x, y) in fractions of the picture, bilinear between cell centres. */
function sample(field: Float64Array, x: number, y: number): number {
  const fx = Math.min(GRID.width - 1, Math.max(0, x * GRID.width - 0.5));
  const fy = Math.min(GRID.height - 1, Math.max(0, y * GRID.height - 0.5));
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(GRID.width - 1, x0 + 1);
  const y1 = Math.min(GRID.height - 1, y0 + 1);
  const at = (xx: number, yy: number): number => field[yy * GRID.width + xx] as number;
  const top = at(x0, y0) + (at(x1, y0) - at(x0, y0)) * (fx - x0);
  const bottom = at(x0, y1) + (at(x1, y1) - at(x0, y1)) * (fx - x0);
  return top + (bottom - top) * (fy - y0);
}

/** Where a picture has no colour to give, the clock is mauve's hue (the default accent). */
const FALLBACK_HUE = hexToOklch(RISTRETTO.mauve.dark).H;

/** The clock's colours over `rgb` (`width` × `height` sRGB bytes, the wallpaper as the screen shows it), for the mode. */
export function gatherClockColours(rgb: Uint8Array, width: number, height: number, dark: boolean): ClockColours {
  const mode = dark ? FIELD.dark : FIELD.light;
  const fields = weights(rgb, width, height);
  const near = fields.map((field) => blur(field, GRID.near));
  const far = fields.map((field) => blur(field, GRID.far));
  const colourAt = (t: number): string => {
    const y = CLOCK.top + CLOCK.height * t;
    const [a, b, w] = [0, 1, 2].map((i) => 0.4 * sample(near[i] as Float64Array, 0.5, y) + 0.6 * sample(far[i] as Float64Array, 0.5, y)) as [
      number,
      number,
      number,
    ];
    const hue = Math.hypot(a, b) > 1e-5 ? ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 : FALLBACK_HUE;
    const chroma = mode.cmin + (mode.cmax - mode.cmin) * Math.min(1, w / mode.wref);
    return oklchToHex({ L: mode.L + mode.top * (1 - t) + mode.foot * t, C: chroma, H: hue });
  };
  return { top: colourAt(0), middle: colourAt(0.5), foot: colourAt(1) };
}

const HEX = str({ pattern: /^#[0-9A-F]{6}$/ });
const Look = obj({ clock: obj({ top: HEX, middle: HEX, foot: HEX }) });
/** `wallpapers.json`, what ships beside Dashi's wallpapers (generate.ts): each look's clock colours. */
const Manifest = record(obj({ light: Look, dark: Look }));

const manifests = new Map<string, Infer<typeof Manifest> | null>();

function manifest(dir: string): Infer<typeof Manifest> | null {
  if (!manifests.has(dir)) {
    let value: unknown = null;
    try {
      value = JSON.parse(readFileSync(join(dir, "wallpapers.json"), "utf8"));
    } catch {
      // No manifest (a checkout without the pictures): no colours to give.
    }
    manifests.set(dir, maybe(Manifest, value));
  }
  return manifests.get(dir) ?? null;
}

/**
 * The lock clock's colours over what the lock shows in this mode (D848): Dashi's own wallpapers carry theirs; for a
 * photo this is null, and its colours are gathered from its pixels (`gatherClockColours`); none at all is mauve.
 */
export function clockColoursFor(choice: WallpaperChoice, dark: boolean, dir: string = WALLPAPER_DIR): ClockColours | null {
  const shown = lockChoice(choice);
  const ref = selectedRef(shown);
  if (isPhotoPath(ref)) return null;
  return manifest(dir)?.[ref]?.[lookFor(shown, dark)].clock ?? null;
}
