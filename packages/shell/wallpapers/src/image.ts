/**
 * Pictures as Float32 arrays of linear light (three interleaved channels): a Gaussian blur by three boxes, a lens's
 * glow round bright light, and the way out to 8 bits: sRGB with a random dither, so long gradients never band, true
 * black kept exactly #000000. Ported from the Mochi set's `walls/src/r/img.js`.
 */

import { hash2 } from "./noise.ts";
import { toLin, toSrgb } from "./srgb.ts";

export const alloc = (width: number, height: number, channels = 3): Float32Array => new Float32Array(new SharedArrayBuffer(width * height * channels * 4));

function boxSizes(sigma: number, n = 3): number[] {
  const ideal = Math.sqrt((12 * sigma * sigma) / n + 1);
  let lower = Math.floor(ideal);
  if (lower % 2 === 0) lower--;
  const upper = lower + 2;
  const m = Math.round((12 * sigma * sigma - n * lower * lower - 4 * n * lower - 3 * n) / (-4 * lower - 4));
  return Array.from({ length: n }, (_, i) => ((i < m ? lower : upper) - 1) / 2);
}

/** One box pass along a line: `count` samples `stride` apart from `start`, edges clamped. */
function boxLine(src: Float32Array, dst: Float32Array, start: number, stride: number, count: number, r: number): void {
  const scale = 1 / (r + r + 1);
  const first = src[start] as number;
  let acc = (r + 1) * first;
  for (let j = 0; j < r; j++) acc += src[start + Math.min(j, count - 1) * stride] as number;
  for (let i = 0; i < count; i++) {
    acc += (src[start + Math.min(i + r, count - 1) * stride] as number) - (i - r - 1 >= 0 ? (src[start + (i - r - 1) * stride] as number) : first);
    dst[start + i * stride] = acc * scale;
  }
}

/** Gaussian blur in place (three box passes each way), edges clamped. */
export function blur(buf: Float32Array, width: number, height: number, channels: number, sigma: number): Float32Array {
  if (sigma < 0.35) return buf;
  const tmp = new Float32Array(buf.length);
  for (const size of boxSizes(sigma)) {
    const r = Math.max(0, Math.round(size));
    if (r === 0) continue;
    for (let y = 0; y < height; y++) for (let c = 0; c < channels; c++) boxLine(buf, tmp, y * width * channels + c, channels, width, r);
    for (let x = 0; x < width; x++) for (let c = 0; c < channels; c++) boxLine(tmp, buf, x * channels + c, width * channels, height, r);
  }
  return buf;
}

/**
 * A lens's glow round bright light, in the light's own colour: the bright part is keyed on each pixel's brightest
 * channel and keeps its hue, then spread by each [sigma, amount] and added. In place.
 */
export function bloom(img: Float32Array, width: number, height: number, threshold: number, spreads: readonly (readonly [number, number])[]): Float32Array {
  const bright = new Float32Array(img.length);
  for (let i = 0; i < img.length; i += 3) {
    const m = Math.max(img[i] as number, img[i + 1] as number, img[i + 2] as number);
    if (m <= threshold) continue;
    const k = (m - threshold) / m;
    bright[i] = (img[i] as number) * k;
    bright[i + 1] = (img[i + 1] as number) * k;
    bright[i + 2] = (img[i + 2] as number) * k;
  }
  for (const [sigma, amount] of spreads) {
    const glow = blur(Float32Array.from(bright), width, height, 3, sigma);
    for (let i = 0; i < img.length; i++) img[i] = (img[i] as number) + (glow[i] as number) * amount;
  }
  return img;
}

/** Below this in every channel a pixel is black, exactly #000000 (true black by night, never a dither's 1). */
const BLACK = 0.4 / 255 / 12.92;

/**
 * Linear light to sRGB bytes with a random dither of one step (seeded by the pixel: the same picture every time),
 * true black kept. Random, not ordered: an ordered pattern, scaled by the GPU to a screen of another size, beats into
 * soft shapes along the picture's faintest gradients (D961).
 */
export function quantize(buf: Float32Array, width: number, height: number): Uint8Array {
  const out = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      const r = buf[i] as number;
      const g = buf[i + 1] as number;
      const b = buf[i + 2] as number;
      if (r < BLACK && g < BLACK && b < BLACK) continue;
      const d = hash2(x, y, 1) - 0.5;
      out[i] = Math.max(0, Math.min(255, Math.round(255 * toSrgb(Math.min(1, r)) + d)));
      out[i + 1] = Math.max(0, Math.min(255, Math.round(255 * toSrgb(Math.min(1, g)) + d)));
      out[i + 2] = Math.max(0, Math.min(255, Math.round(255 * toSrgb(Math.min(1, b)) + d)));
    }
  }
  return out;
}

const LINEAR = Float32Array.from({ length: 256 }, (_, i) => toLin(i / 255));

/** A part of a picture, in fractions of its width and height. */
export interface Window {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const WHOLE: Window = { x0: 0, y0: 0, x1: 1, y1: 1 };

/**
 * sRGB bytes (a window of them, the whole picture by default) made `w` × `h` by averaging in linear light: each
 * output pixel the mean of the input area it covers.
 */
export function shrink(rgb: Uint8Array, width: number, height: number, w: number, h: number, part: Window = WHOLE): Uint8Array {
  const out = new Uint8Array(w * h * 3);
  const left = part.x0 * width;
  const top = part.y0 * height;
  const spanX = (part.x1 - part.x0) * width;
  const spanY = (part.y1 - part.y0) * height;
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor(top + (y * spanY) / h);
    const y1 = Math.min(height, Math.max(y0 + 1, Math.floor(top + ((y + 1) * spanY) / h)));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor(left + (x * spanX) / w);
      const x1 = Math.min(width, Math.max(x0 + 1, Math.floor(left + ((x + 1) * spanX) / w)));
      const sum = [0, 0, 0];
      for (let j = y0; j < y1; j++) {
        for (let i = x0; i < x1; i++) {
          const at = (j * width + i) * 3;
          for (let c = 0; c < 3; c++) sum[c] = (sum[c] as number) + (LINEAR[rgb[at + c] as number] as number);
        }
      }
      const n = (y1 - y0) * (x1 - x0);
      for (let c = 0; c < 3; c++) out[(y * w + x) * 3 + c] = Math.round(255 * toSrgb((sum[c] as number) / n));
    }
  }
  return out;
}
