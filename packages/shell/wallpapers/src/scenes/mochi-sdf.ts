/**
 * Mochi's shapes as signed distances: each sweet a squircle cushion (a superellipsoid, plan exponent 4 as the icon
 * tile's curve, profile 2), the floor an exact plane; the ray march, the normal, soft shadows, ambient occlusion and
 * the round softbox a ray may see. Ported from the Mochi set's `walls/src/scenes/mochi.js`.
 */

import type { Lin } from "../colour.ts";
import { clamp, smooth } from "../noise.ts";

export type Vec = [number, number, number];

/** One sweet: where it lies on the table, its half-width `a` and half-height `c`, its turn, and its filling's inks. */
export interface Sweet {
  x: number;
  z: number;
  a: number;
  c: number;
  cs: number;
  sn: number;
  /** The filling by night: its colour's Dark tone. */
  fd: Lin;
  /** The filling by day: a pastel of its hue. */
  fl: Lin;
}

/** The scene once prepared: the sweets, the camera, the key light and the softbox. */
export interface MochiState {
  sweets: Sweet[];
  width: number;
  height: number;
  dark: boolean;
  eye: Vec;
  fw: Vec;
  rt: Vec;
  up: Vec;
  fovY: number;
  aspect: number;
  key: Vec;
  box: { x: number; y: number; z: number; b: number };
}

export const norm = (v: Vec): Vec => {
  const n = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / n, v[1] / n, v[2] / n];
};

/** A squircle cushion of half-width a and half-height c, conservative. */
function sdCushion(qx: number, qy: number, qz: number, a: number, c: number): number {
  const u = Math.abs(qx) / a;
  const w = Math.abs(qz) / a;
  const u4 = u ** 4 + w ** 4;
  const f0 = Math.sqrt(Math.sqrt(u4) + (qy / c) ** 2);
  if (f0 > 2.2) return (f0 - 1) * Math.min(a, c) * 0.9;
  const k = 1 / (2 * f0 * Math.max(1e-9, Math.sqrt(u4)));
  const gx = (k * 2 * u ** 3) / a;
  const gz = (k * 2 * w ** 3) / a;
  const gy = qy / (c * c * f0);
  return ((f0 - 1) / Math.max(1e-6, Math.hypot(gx, gy, gz))) * 0.62;
}

/** (x, z) in the sweet's own frame. */
export const local = (o: Sweet, x: number, z: number): [number, number] => {
  const dx = x - o.x;
  const dz = z - o.z;
  return [dx * o.cs + dz * o.sn, -dx * o.sn + dz * o.cs];
};

/** The sweet's skin: its centre a little sunk under half its height (it is soft; its round foot is under the table). */
function sdSweet(o: Sweet, x: number, y: number, z: number): number {
  const [lx, lz] = local(o, x, z);
  return sdCushion(lx, y - o.c * 0.55, lz, o.a, o.c);
}

/** Its footprint on the floor (a 2D squircle distance, approximate): where the slumped sweet meets the table. */
export function sdFoot(o: Sweet, x: number, z: number): number {
  const [lx, lz] = local(o, x, z);
  return (lx ** 4 + lz ** 4) ** 0.25 - o.a * 0.84;
}

/** The sweet the last `sdf` found nearest (each worker has its own module, so its own). */
export let hit = -1;

export function sdf(st: MochiState, x: number, y: number, z: number): number {
  let d = 1e9;
  let id = -1;
  for (let i = 0; i < st.sweets.length; i++) {
    const o = st.sweets[i] as Sweet;
    if (Math.abs(x - o.x) > o.a * 1.6 + d || Math.abs(z - o.z) > o.a * 1.6 + d) continue;
    const e = sdSweet(o, x, y, z);
    if (e < d) {
      d = e;
      id = i;
    }
  }
  hit = id;
  return d;
}

/** How far along (o + t d) the first sweet is, or -1 within `tmax`. */
export function march(st: MochiState, o: Vec, d: Vec, tmax: number): number {
  let t = 0.01;
  for (let i = 0; i < 240; i++) {
    const e = sdf(st, o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t);
    if (e < 0.0005 * (1 + t * 0.05)) return t;
    t += Math.max(e, 0.0015);
    if (t > tmax) return -1;
  }
  return -1;
}

export function normal(st: MochiState, x: number, y: number, z: number): Vec {
  const e = 0.002;
  const a = sdf(st, x + e, y - e, z - e);
  const b = sdf(st, x - e, y - e, z + e);
  const c = sdf(st, x - e, y + e, z - e);
  const d = sdf(st, x + e, y + e, z + e);
  return norm([a - b - c + d, -a - b + c + d, -a + b - c + d]);
}

export function softShadow(st: MochiState, x: number, y: number, z: number, l: Vec, k: number): number {
  let res = 1;
  let t = 0.02;
  for (let i = 0; i < 96; i++) {
    const h = sdf(st, x + l[0] * t, y + l[1] * t, z + l[2] * t);
    if (h < 0.0002) return 0;
    res = Math.min(res, (k * h) / t);
    t += clamp(h, 0.01, 0.25);
    if (t > 14) break;
  }
  const r = clamp(res);
  return r * r * (3 - 2 * r);
}

export function occlusion(st: MochiState, x: number, y: number, z: number, n: Vec): number {
  let o = 0;
  let w = 1;
  for (let i = 1; i <= 5; i++) {
    const h = 0.05 * i * i * 0.5 + 0.02;
    o += w * (h - sdf(st, x + n[0] * h, y + n[1] * h, z + n[2] * h));
    w *= 0.6;
  }
  return clamp(1 - 1.4 * o);
}

/** The softbox, a round light of radius b over the group: a reflected ray's chance to see it. */
export function seesBox(st: MochiState, x: number, y: number, z: number, r: Vec): number {
  if (r[1] <= 0.05) return 0;
  const t = (st.box.y - y) / r[1];
  const n = Math.hypot(x + r[0] * t - st.box.x, z + r[2] * t - st.box.z) / st.box.b;
  return 1 - smooth(0.4, 1.4, n);
}
