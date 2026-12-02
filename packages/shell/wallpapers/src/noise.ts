/**
 * The renderer's randomness: a seeded generator, integer hashes, gradient and value noise and their fractal sums.
 * Pure functions with no allocation in the hot paths: every worker calls them billions of times. Ported from the
 * Mochi set's renderer (`dashi-0.10.0-design/vision-v1/mochi/walls/src/r/lib.js`), Dashi's own (MIT).
 */

export const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Hermite smoothstep of `x` from `a` to `b`. */
export const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const fade = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);

/** A seeded generator (mulberry32): the same seed always draws the same picture. */
export interface Rng {
  (): number;
  range(lo: number, hi: number): number;
}

export function rng(seed: number): Rng {
  let a = seed >>> 0;
  const next = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Object.assign(next, { range: (lo: number, hi: number): number => lo + (hi - lo) * next() });
}

/** Integer hash of two ints (and a seed) into [0, 1). */
export function hash2(x: number, y: number, s = 0): number {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(s | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Integer hash of three ints (and a seed) into [0, 1). */
export function hash3(x: number, y: number, z: number, s = 0): number {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(z | 0, 0x9e3779b1) ^ Math.imul(s | 0, 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const TAU = 6.283185307;

function grad2(ix: number, iy: number, s: number, dx: number, dy: number): number {
  const a = hash2(ix, iy, s) * TAU;
  return Math.cos(a) * dx + Math.sin(a) * dy;
}

/** Gradient (Perlin) noise in 2D, about [-0.7, 0.7]. */
export function perlin2(x: number, y: number, s = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = fade(xf);
  const v = fade(yf);
  const n00 = grad2(xi, yi, s, xf, yf);
  const n10 = grad2(xi + 1, yi, s, xf - 1, yf);
  const n01 = grad2(xi, yi + 1, s, xf, yf - 1);
  const n11 = grad2(xi + 1, yi + 1, s, xf - 1, yf - 1);
  return lerp(lerp(n00, n10, u), lerp(n01, n11, u), v);
}

function grad3(ix: number, iy: number, iz: number, s: number, dx: number, dy: number, dz: number): number {
  const t = hash3(ix, iy, iz, s) * TAU;
  const c = hash3(iz, ix, iy, s + 7) * 2 - 1;
  const r = Math.sqrt(1 - c * c);
  return Math.cos(t) * r * dx + Math.sin(t) * r * dy + c * dz;
}

/** Gradient noise in 3D. */
export function perlin3(x: number, y: number, z: number, s = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf = x - xi;
  const yf = y - yi;
  const zf = z - zi;
  const u = fade(xf);
  const v = fade(yf);
  const w = fade(zf);
  const x00 = lerp(grad3(xi, yi, zi, s, xf, yf, zf), grad3(xi + 1, yi, zi, s, xf - 1, yf, zf), u);
  const x10 = lerp(grad3(xi, yi + 1, zi, s, xf, yf - 1, zf), grad3(xi + 1, yi + 1, zi, s, xf - 1, yf - 1, zf), u);
  const x01 = lerp(grad3(xi, yi, zi + 1, s, xf, yf, zf - 1), grad3(xi + 1, yi, zi + 1, s, xf - 1, yf, zf - 1), u);
  const x11 = lerp(grad3(xi, yi + 1, zi + 1, s, xf, yf - 1, zf - 1), grad3(xi + 1, yi + 1, zi + 1, s, xf - 1, yf - 1, zf - 1), u);
  return lerp(lerp(x00, x10, v), lerp(x01, x11, v), w);
}

/** A fractal sum of 2D gradient noise. */
export function fbm2(x: number, y: number, octaves = 5, s = 0, lacunarity = 2.03, gain = 0.5): number {
  let amplitude = 0.5;
  let frequency = 1;
  let sum = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amplitude * perlin2(x * frequency, y * frequency, s + i * 17);
    frequency *= lacunarity;
    amplitude *= gain;
  }
  return sum;
}

/** Value noise, cheap, in [0, 1). */
export function value2(x: number, y: number, s = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = fade(x - xi);
  const v = fade(y - yi);
  return lerp(lerp(hash2(xi, yi, s), hash2(xi + 1, yi, s), u), lerp(hash2(xi, yi + 1, s), hash2(xi + 1, yi + 1, s), u), v);
}
