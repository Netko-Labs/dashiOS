/**
 * Mochi's light. By day the sweets lie on a milk sweep under one round softbox: milky rice-cake skin with the
 * filling showing through where the skin is thin, the floor's bounce keeping every side in its colour. By night the
 * room is dark and each filling is a lamp, glowing through the milk and pooling on the black floor round its sweet.
 * Ported from the Mochi set's `walls/src/scenes/mochi.js`.
 */

import { clamp, perlin3, smooth } from "../noise.ts";
import { hit, local, type MochiState, march, norm, normal, occlusion, type Sweet, sdFoot, sdf, seesBox, softShadow, type Vec } from "./mochi-sdf.ts";

const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const reflect = (d: Vec, n: Vec): Vec => {
  const dn = dot(d, n);
  return [d[0] - 2 * dn * n[0], d[1] - 2 * dn * n[1], d[2] - 2 * dn * n[2]];
};

/** Where a point of a sweet's skin is: its normals (smooth, and tilted a hair by the rice flour), and how thin the skin over the filling is. */
interface Skin {
  n0: Vec;
  n: Vec;
  nv: number;
  hot: number;
  hgt: number;
  occ: number;
  sh: number;
}

function skinAt(st: MochiState, o: Sweet, p: Vec, d: Vec): Skin {
  const [x, y, z] = p;
  const n0 = normal(st, x, y, z);
  const gk = 38 / o.a;
  const gx = perlin3(x * gk, y * gk, z * gk, 3) * 0.06;
  const gz = perlin3(x * gk + 9, y * gk, z * gk, 4) * 0.06;
  const n = norm([n0[0] + gx, n0[1], n0[2] + gz]);
  // the filling seen through the skin: strongest in the top's middle, fading along the tile's own squircle lines to a milk rim
  const [lx, lz] = local(o, x, z);
  const rho = ((lx / o.a) ** 4 + (lz / o.a) ** 4) ** 0.25;
  const sh = softShadow(st, x + n0[0] * 0.01, y + n0[1] * 0.01, z + n0[2] * 0.01, st.key, 5);
  return { n0, n, nv: Math.max(0, -dot(n, d)), hot: 1 - smooth(0.3, 1.0, rho), hgt: clamp(y / (o.c * 1.55)), occ: occlusion(st, x, y, z, n0), sh };
}

/** By day: the skin's milk with the filling's pastel in it, lit by the softbox, the room and the floor's bounce. */
function sweetByDay(st: MochiState, o: Sweet, p: Vec, d: Vec, s: Skin, out: Float64Array): void {
  const skin = [0.945, 0.93, 0.92];
  const thin = s.hot ** 0.85 * (0.66 + 0.34 * s.hgt);
  const tau = Math.min(1, 1.08 * thin);
  const dif = Math.max(0, (dot(s.n, st.key) + 0.3) / 1.3) * (0.3 + 0.7 * s.sh);
  const sky = 0.4 * (0.55 + 0.45 * s.n[1]) * s.occ;
  // the room's light from the front, and the milk floor's bounce into the sides: no side of a sweet goes grey
  const front = 0.2 * Math.max(0, -dot(s.n, st.fw)) + 0.16 * Math.max(0, -s.n[1] * 0.3 + 0.7) * s.occ;
  // the light inside the skin: milk scatters, so the rim glows a little
  const sss = 0.2 * (1 - s.nv) * (0.6 + 0.4 * s.occ);
  // the softbox, reflected in the smooth skin (not the powder): a soft round light on each top
  const fr = 0.035 + 0.3 * (1 - s.nv) ** 5;
  const spec = seesBox(st, p[0], p[1], p[2], reflect(d, s.n0)) * (0.18 + fr) * (0.3 + 0.7 * s.sh);
  for (let c = 0; c < 3; c++) {
    const albedo = (skin[c] as number) + ((o.fl[c] as number) - (skin[c] as number)) * tau;
    out[c] = albedo * (dif + sky + front + sss) * (0.84 + 0.16 * s.occ) + spec * 0.5;
  }
}

/** By night: the filling is the light, through the thin top strongly and the rim a little, never white. */
function sweetByNight(st: MochiState, o: Sweet, p: Vec, d: Vec, s: Skin, out: Float64Array): void {
  const glow = 0.5 * s.hot + 0.27 * (0.55 + 0.45 * s.hgt) + 0.12;
  const keyLight = 0.09 * Math.max(0, dot(s.n, st.key)) * s.sh * s.occ + 0.05 * (1 - s.nv) ** 3 * s.occ;
  const spec = seesBox(st, p[0], p[1], p[2], reflect(d, s.n0)) * 0.06 * s.sh;
  const cool = [0.82, 0.86, 1.0];
  for (let c = 0; c < 3; c++) out[c] = ((o.fd[c] as number) * glow + 0.16 * s.hot * s.hot) * (0.78 + 0.22 * s.occ) + keyLight * (cool[c] as number) + spec;
}

export function shadeSweet(st: MochiState, o: Sweet, p: Vec, d: Vec, out: Float64Array): void {
  const skin = skinAt(st, o, p, d);
  if (st.dark) sweetByNight(st, o, p, d, skin, out);
  else sweetByDay(st, o, p, d, skin, out);
}

/** By day the milk sweep: the key's shadows, each filling's colour bounced a little, a contact shade under each sweet. */
function floorByDay(st: MochiState, x: number, z: number, out: Float64Array): void {
  const base = [0.945, 0.925, 0.905];
  const sh = softShadow(st, x, 0.001, z, st.key, 4.5);
  const lit = 0.5 + 0.48 * sh;
  const bounce = [0, 0, 0];
  let contact = 1;
  for (const o of st.sweets) {
    const e = sdFoot(o, x, z);
    const k = 0.1 * Math.exp(-Math.max(0, e) / (0.35 * o.a)) * (1 - 0.4 * sh);
    for (let c = 0; c < 3; c++) bounce[c] = (bounce[c] as number) + (o.fl[c] as number) * k;
    contact *= 1 - 0.32 * Math.exp(-Math.max(0, e) / (0.09 * o.a)) * (e > -0.05 ? 1 : 0.8);
  }
  for (let c = 0; c < 3; c++) out[c] = ((base[c] as number) * lit + (bounce[c] as number)) * contact;
}

/** By night black, lit only round each sweet by its own filling (a pool the shape of its tile), with a faint mirror of the sweets. */
function floorByNight(st: MochiState, x: number, z: number, d: Vec, out: Float64Array): void {
  const pool = [0, 0, 0];
  for (const o of st.sweets) {
    const e = sdFoot(o, x, z);
    if (e > o.a * 2.2) continue;
    const k = 0.42 * Math.exp(-Math.max(0, e) / (0.17 * o.a)) * (e < 0 ? 0.4 : 1);
    for (let c = 0; c < 3; c++) pool[c] = (pool[c] as number) + (o.fd[c] as number) * k;
  }
  // black acrylic: a faint mirror of the glowing sweets
  const r: Vec = [d[0], -d[1], d[2]];
  const from: Vec = [x, 0.002, z];
  const t = march(st, from, r, 20);
  if (t > 0) {
    const p: Vec = [x + r[0] * t, 0.002 + r[1] * t, z + r[2] * t];
    sdf(st, p[0], p[1], p[2]);
    const seen = new Float64Array(3);
    shadeSweet(st, st.sweets[hit] as Sweet, p, r, seen);
    const f = 0.012 + 0.05 * (1 - Math.abs(d[1])) ** 4;
    for (let c = 0; c < 3; c++) pool[c] = (pool[c] as number) + (seen[c] as number) * f;
  }
  for (let c = 0; c < 3; c++) out[c] = pool[c] as number;
}

export function shadeFloor(st: MochiState, x: number, z: number, d: Vec, out: Float64Array): void {
  if (st.dark) floorByNight(st, x, z, d, out);
  else floorByDay(st, x, z, out);
}
