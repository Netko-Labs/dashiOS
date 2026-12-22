/**
 * The clock's glass takes the wallpaper's colour (LK-2; decisions.md D987), worked out once when the wallpaper,
 * the mode or the screen changes, never as the minutes turn. From a small still of the wallpaper (96 × 60 on a
 * 16:10 screen, as the screen shows it), each pixel gives its hue as much as it is colourful (OKLCH chroma over
 * 0.035); the hues are gathered near (σ 6 % of the width) and far (σ 18 %) and mixed 0.4 to 0.6, as the
 * reference set's `walls20.py` does. The clock takes that hue, a chroma as strong as the colour round it and
 * the mode's lightness, lighter at the figures' top than at their foot; a wallpaper with no colour gives
 * mauve's hue. The glass is drawn in bands, one colour each from the clock's middle, and floored together for
 * 3:1 + 0.3 against the wallpaper under each, by one shift, so the light from above never breaks (D987). Where a
 * photo is too busy for that shift (it moves at most `reach`), a feathered plate gathers behind the clock, only as
 * strong as the floor needs, and the bands are floored on the photo seen through it (D1163): over a photo that fills
 * the screen the photo's own frost (frost.ts, D1254), floored at the bare floor on the still blurred as the frost
 * blurs it; elsewhere a wash. Pure: the still comes in as bytes.
 */

import { LOCK_CLOCK, LOCK_SCREEN, oklchToHex } from "@dashios/ui";

const CC = LOCK_SCREEN.clockColour;

/** A still: packed RGB, `width` × `height`. */
export interface Still {
  width: number;
  height: number;
  rgb: Uint8Array;
}

/** Where the clock's glass is on the screen, as shares of its width and height (0 to 1). */
export interface ClockBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The glass's colours: `cells[row][column]` as `#RRGGBB`, and the one at its middle; the plate behind it (0: none). */
export interface ClockGlass {
  cells: string[][];
  middle: string;
  /** How strong the plate behind the clock is, 0 to 1 (D1163): 0 where the photo lets the clock hold its floor. */
  plate: number;
  /** The plate is the photo's frost, `plate` its tint (0: the blur alone holds), not a wash (D1254). */
  frost: boolean;
}

const linear = (byte: number): number => {
  const c = byte / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** sRGB bytes in OKLab. */
export function oklabOf(r: number, g: number, b: number): [number, number, number] {
  const [lr, lg, lb] = [linear(r), linear(g), linear(b)];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** WCAG's relative luminance of sRGB bytes. */
const luminance = (r: number, g: number, b: number): number => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

const hexLuminance = (hex: string): number => {
  const n = Number.parseInt(hex.slice(1, 7), 16);
  return luminance((n >> 16) & 255, (n >> 8) & 255, n & 255);
};

/** A separable Gaussian over a `w` × `h` grid, its edges clamped (walls20.py's `_blur`). */
export function gaussian(grid: Float64Array, w: number, h: number, sigma: number): Float64Array {
  const radius = Math.max(1, Math.floor(3 * sigma));
  const kernel = Array.from({ length: 2 * radius + 1 }, (_, i) => Math.exp(-((i - radius) ** 2) / (2 * sigma * sigma)));
  const sum = kernel.reduce((total, each) => total + each, 0);
  const k = kernel.map((each) => each / sum);
  const across = new Float64Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let v = 0;
      for (let j = 0; j < k.length; j++) v += (k[j] ?? 0) * (grid[y * w + Math.min(w - 1, Math.max(0, x + j - radius))] ?? 0);
      across[y * w + x] = v;
    }
  const out = new Float64Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let v = 0;
      for (let j = 0; j < k.length; j++) v += (k[j] ?? 0) * (across[Math.min(h - 1, Math.max(0, y + j - radius)) * w + x] ?? 0);
      out[y * w + x] = v;
    }
  return out;
}

/** The gathered colour field: a, b and weight, near and far mixed, per pixel of the still. */
export function colourField(still: Still): { a: Float64Array; b: Float64Array; w: Float64Array } {
  const n = still.width * still.height;
  const [A, B, W] = [new Float64Array(n), new Float64Array(n), new Float64Array(n)];
  for (let i = 0; i < n; i++) {
    const [, a, b] = oklabOf(still.rgb[3 * i] ?? 0, still.rgb[3 * i + 1] ?? 0, still.rgb[3 * i + 2] ?? 0);
    const chroma = Math.hypot(a, b);
    const weight = Math.max(0, chroma - CC.colourful);
    if (weight > 0) [A[i], B[i], W[i]] = [(weight * a) / chroma, (weight * b) / chroma, weight];
  }
  const mixed = (grid: Float64Array): Float64Array => {
    const near = gaussian(grid, still.width, still.height, CC.near * still.width);
    const far = gaussian(grid, still.width, still.height, CC.far * still.width);
    return near.map((each, i) => CC.mix.near * each + CC.mix.far * (far[i] ?? 0));
  };
  return { a: mixed(A), b: mixed(B), w: mixed(W) };
}

/** The field at a point of the still (pixel units), bilinear. */
function sample(field: ReturnType<typeof colourField>, still: Still, x: number, y: number): [number, number, number] {
  const fx = Math.min(still.width - 1, Math.max(0, x - 0.5));
  const fy = Math.min(still.height - 1, Math.max(0, y - 0.5));
  const [x0, y0] = [Math.floor(fx), Math.floor(fy)];
  const [x1, y1] = [Math.min(still.width - 1, x0 + 1), Math.min(still.height - 1, y0 + 1)];
  const [tx, ty] = [fx - x0, fy - y0];
  const at = (grid: Float64Array): number => {
    const top = (grid[y0 * still.width + x0] ?? 0) * (1 - tx) + (grid[y0 * still.width + x1] ?? 0) * tx;
    const foot = (grid[y1 * still.width + x0] ?? 0) * (1 - tx) + (grid[y1 * still.width + x1] ?? 0) * tx;
    return top * (1 - ty) + foot * ty;
  };
  return [at(field.a), at(field.b), at(field.w)];
}

/** The glass's colour for a gathered (a, b, weight), `t` down the figures (0 their top, 1 their foot). */
export function glassColour(a: number, b: number, weight: number, t: number, mode: "light" | "dark"): { L: number; C: number; H: number } {
  const look = CC[mode];
  const H = Math.hypot(a, b) > 1e-5 ? ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 : CC.fallbackHue;
  const C = look.chroma.min + (look.chroma.max - look.chroma.min) * Math.min(1, weight / look.chroma.full);
  return { L: look.L + look.top * (1 - t) + look.foot * t, C, H };
}

/** The lightest and darkest of the still under a rectangle (pixel units): the grounds a cell must read on. */
function groundsUnder(still: Still, x0: number, y0: number, x1: number, y1: number): [number, number] {
  let [low, high] = [1, 0];
  const [left, right] = [Math.max(0, Math.floor(x0)), Math.min(still.width - 1, Math.ceil(x1))];
  const [top, foot] = [Math.max(0, Math.floor(y0)), Math.min(still.height - 1, Math.ceil(y1))];
  for (let y = top; y <= foot; y++)
    for (let x = left; x <= right; x++) {
      const i = 3 * (y * still.width + x);
      const Y = luminance(still.rgb[i] ?? 0, still.rgb[i + 1] ?? 0, still.rgb[i + 2] ?? 0);
      [low, high] = [Math.min(low, Y), Math.max(high, Y)];
    }
  return [low, high];
}

const ratio = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/**
 * The shift in lightness that makes every band hold `CC.ratio` on the wallpaper under it, the same for all, so the
 * glass stays lit from above with no break across the figures: darker by day and lighter by night, and the other
 * way where that can't hold (a white photo by night: the photo decides, the mode breaks ties); the better of the
 * two where neither can. It moves at most `CC.reach`, so a busy photo keeps a deep colour.
 */
export function floorShift(
  bands: readonly { L: number; C: number; H: number }[],
  grounds: readonly [number, number][],
  mode: "light" | "dark",
  target: number = CC.ratio,
): number {
  const worst = (shift: number): number => worstRatio(bands, grounds, shift);
  const walk = (step: number): number => {
    let shift = 0;
    const edge = (): boolean => Math.abs(shift) >= CC.reach || bands.some((band) => band.L + shift <= 0.12 || band.L + shift >= 0.98);
    while (worst(shift) < target && !edge()) shift += step;
    return shift;
  };
  const first = walk(mode === "light" ? -0.02 : 0.02);
  if (worst(first) >= target) return first;
  const other = walk(mode === "light" ? 0.02 : -0.02);
  return worst(other) > worst(first) ? other : first;
}

/** The least ratio any band holds on its grounds, its lightness moved by `shift`. */
export function worstRatio(bands: readonly { L: number; C: number; H: number }[], grounds: readonly [number, number][], shift: number): number {
  return Math.min(
    ...bands.map((band, i) => Math.min(...(grounds[i] ?? [0, 1]).map((ground) => ratio(hexLuminance(oklchToHex({ ...band, L: band.L + shift })), ground)))),
  );
}

/** sRGB's encoding of a luminance, and back. */
const encode = (Y: number): number => (Y <= 0.0031308 ? 12.92 * Y : 1.055 * Y ** (1 / 2.4) - 0.055);
const decode = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

/**
 * The lightest and darkest a band reads on through the plate at strength `alpha`, the plate's luminance `plate`:
 * the photo's washed both in light and in sRGB's encoding (a screen blends one way or the other), the worse of the
 * two each way, so the floor holds whichever it is.
 */
export function washed([low, high]: readonly [number, number], alpha: number, plate: number): [number, number] {
  const inLight = (Y: number): number => alpha * plate + (1 - alpha) * Y;
  const encoded = (Y: number): number => decode(alpha * encode(plate) + (1 - alpha) * encode(Y));
  return [Math.min(inLight(low), encoded(low)), Math.max(inLight(high), encoded(high))];
}

/**
 * The weakest of `steps` that lets the bands hold `target` on `grounds` seen through it (the strongest if none does),
 * its shift, and whether it holds.
 */
function weakestPlate(
  bands: readonly { L: number; C: number; H: number }[],
  grounds: readonly [number, number][],
  mode: "light" | "dark",
  steps: readonly number[],
  target: number,
): { plate: number; shift: number; holds: boolean } {
  const plate = hexLuminance(mode === "light" ? LOCK_CLOCK.solid.milk : LOCK_CLOCK.solid.black);
  let last = { plate: 0, shift: 0, holds: false };
  for (const alpha of steps) {
    const through = grounds.map((ground) => washed(ground, alpha, plate));
    const shift = floorShift(bands, through, mode, target);
    last = { plate: alpha, shift, holds: worstRatio(bands, through, shift) >= target };
    if (last.holds) return last;
  }
  return last;
}

/**
 * The plate behind the clock (D1163, D1254): none where the bands hold their floor on the photo; else, with the
 * grounds of the photo as its frost shows it (`frosted`), the frost at the weakest tint that holds the bare floor on
 * them; else (or where no tint of the frost holds) a wash at the weakest step that holds `plate.ratio` on the photo
 * seen through it. And the shift it takes.
 */
export function plateFor(
  bands: readonly { L: number; C: number; H: number }[],
  grounds: readonly [number, number][],
  mode: "light" | "dark",
  frosted: readonly [number, number][] | null = null,
): { plate: number; shift: number; frost: boolean } {
  const bare = floorShift(bands, grounds, mode);
  if (worstRatio(bands, grounds, bare) >= CC.ratio) return { plate: 0, shift: bare, frost: false };
  const frost = frosted ? weakestPlate(bands, frosted, mode, CC.plate.frost.steps, CC.ratio) : null;
  if (frost?.holds) return { plate: frost.plate, shift: frost.shift, frost: true };
  const wash = weakestPlate(bands, grounds, mode, CC.plate.steps, CC.plate.ratio);
  return { plate: wash.plate, shift: wash.shift, frost: false };
}

/** One band's colour walked until it holds on its grounds (as `floorShift` does for the whole clock). */
export function floored(colour: { L: number; C: number; H: number }, grounds: [number, number], mode: "light" | "dark"): string {
  return oklchToHex({ ...colour, L: colour.L + floorShift([colour], [grounds], mode) });
}

/**
 * The clock's glass over `still` (null: no colour to read, mauve's hue) in `mode`, for a clock at `box`: a band a row.
 * `frosted`: the still as the frost would show it (frost.ts), where the plate may be the photo's frost.
 */
export function clockGlass(still: Still | null, mode: "light" | "dark", box: ClockBox, frosted: Still | null = null): ClockGlass {
  const field = still ? colourField(still) : null;
  const bands: { L: number; C: number; H: number }[] = [];
  const grounds: [number, number][] = [];
  const frostGrounds: [number, number][] = [];
  for (let row = 0; row < CC.rows; row++) {
    const t = (row + 0.5) / CC.rows;
    if (!still || !field) {
      bands.push(glassColour(0, 0, 0, t, mode));
      continue;
    }
    const sx = (box.left + box.width / 2) * still.width;
    const sy = (box.top + t * box.height) * still.height;
    const [a, b, w] = sample(field, still, sx, sy);
    bands.push(glassColour(a, b, w, t, mode));
    const half = { w: (box.width / 2) * still.width, h: (box.height / CC.rows / 2) * still.height };
    grounds.push(groundsUnder(still, sx - half.w, sy - half.h, sx + half.w, sy + half.h));
    if (frosted) frostGrounds.push(groundsUnder(frosted, sx - half.w, sy - half.h, sx + half.w, sy + half.h));
  }
  const { plate, shift, frost } = still ? plateFor(bands, grounds, mode, frosted ? frostGrounds : null) : { plate: 0, shift: 0, frost: false };
  const cells = bands.map((band) => [oklchToHex({ ...band, L: band.L + shift })]);
  const middle = cells[Math.floor(CC.rows / 2)]?.[0] ?? oklchToHex(glassColour(0, 0, 0, 0.5, mode));
  return { cells, middle, plate, frost };
}

/** A still dimmed by a fifth: a person's photo by night (LK-1); Dashi's own wallpapers draw their own Dark. */
export function dimmed(still: Still, by = 0.8): Still {
  return { ...still, rgb: still.rgb.map((byte) => Math.round(byte * by)) };
}
