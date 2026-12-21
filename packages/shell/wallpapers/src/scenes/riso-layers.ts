/**
 * Riso's poster as layers, printed in order: each an ink, a shape (a signed distance, negative inside), a tint (how
 * much ink, screened grain by grain) and its misregistration. Laid out in units of the frame's short side (10), from
 * three corners: the middle (the windows, the lock's clock and you) and the top-right quarter (Control Center, the
 * notifications, the widget column) stay paper. Ported from the Mochi set's `walls/src/scenes/riso.js`.
 */

import type { RistrettoName } from "@dashios/ui";
import { clamp, rng, smooth } from "../noise.ts";

export interface Layer {
  ink: RistrettoName;
  reg: [number, number];
  sd: (x: number, y: number) => number;
  tint: (x: number, y: number) => number;
  seed: number;
}

const sdCircle = (x: number, y: number, cx: number, cy: number, r: number): number => Math.hypot(x - cx, y - cy) - r;

function sdCapsule(x: number, y: number, ax: number, ay: number, bx: number, by: number, r: number): number {
  const pax = x - ax;
  const pay = y - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = clamp((pax * bax + pay * bay) / (bax * bax + bay * bay));
  return Math.hypot(pax - bax * h, pay - bay * h) - r;
}

function sdSquircle(x: number, y: number, cx: number, cy: number, a: number, rot: number): number {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const lx = ((x - cx) * c + (y - cy) * s) / a;
  const ly = (-(x - cx) * s + (y - cy) * c) / a;
  return ((lx ** 4 + ly ** 4) ** 0.25 - 1) * a * 0.92;
}

/** The inks by role, none warm: by night glass and the lock's frost dim a colour, and a dim lemon is olive (WP-2). */
const INKS = {
  dome: "sapphire",
  stick: "pink",
  twist: "mauve",
  disc: "pink",
  square: "mauve",
  ring: "teal",
  dot: "blue",
  sprinkles: ["mauve", "sapphire", "pink"],
} as const satisfies Record<string, RistrettoName | readonly RistrettoName[]>;

export const RISO_INKS: readonly RistrettoName[] = ["sapphire", "pink", "mauve", "teal", "blue"];

type Shape = Omit<Layer, "reg" | "seed">;

/** The gumdrop in the bottom-left corner, and on its shoulder the short stick of rock with its twist. */
function corner(V: number, k: number): Shape[] {
  const dx = 0.5;
  const dy = V + 1.15 * k;
  const dr = 4.25 * k;
  const ax = -0.6;
  const ay = V - 3.4 * k;
  const bx = 3.35 * k;
  const by = V - 1.85 * k;
  const sr = 0.5 * k;
  const length = Math.hypot(bx - ax, by - ay);
  const tx = (bx - ax) / length;
  const ty = (by - ay) / length;
  const twist = (x: number, y: number): number => {
    const d = sdCapsule(x, y, ax, ay, bx, by, sr);
    const along = (x - ax) * tx + (y - ay) * ty;
    const across = -(x - ax) * ty + (y - ay) * tx;
    const s2 = (((along + across * 1.25 + 0.18 * across * across) % 0.66) + 0.66) % 0.66;
    return Math.max(d, Math.abs(s2 - 0.33) - 0.085);
  };
  return [
    { ink: INKS.dome, sd: (x, y) => sdCircle(x, y, dx, dy, dr), tint: (_x, y) => 0.4 + 0.6 * smooth(V - dr * 0.75, V - 0.2, y) },
    { ink: INKS.stick, sd: (x, y) => sdCapsule(x, y, ax, ay, bx, by, sr), tint: () => 0.97 },
    { ink: INKS.twist, sd: twist, tint: () => 0.95 },
  ];
}

/** The lollipop, whole, in the top-left corner, its spiral groove knocked out, screened lighter towards the middle. */
function lollipop(k: number): Shape {
  const cx = 1.45 * k;
  const cy = 3.5 * k;
  const cr = 2.2 * k;
  const pitch = 0.55 * k;
  const sd = (x: number, y: number): number => {
    const d = sdCircle(x, y, cx, cy, cr);
    const r = Math.hypot(x - cx, y - cy);
    const a = Math.atan2(y - cy, x - cx);
    const sp = (((r - (pitch * a) / (2 * Math.PI)) % pitch) + pitch) % pitch;
    const groove = r > 0.4 * k && r < cr - 0.3 * k ? Math.abs(sp - pitch / 2) - 0.045 * k : 1;
    return Math.max(d, -groove);
  };
  return { ink: INKS.disc, sd, tint: (x, y) => 0.45 + 0.55 * smooth(-1.6 * k, 1.8 * k, -((x - cx) * 0.75 + (y - cy) * 0.66)) };
}

/** The caramel (Dashi's squircle) in the bottom-right corner, the candy ring over its corner, and one small sweet. */
function others(U: number, V: number, k: number): Shape[] {
  const qx = U - 1.3 * k;
  const qy = V - 1.25 * k;
  const rx = U - 2.6 * k;
  const ry = V - 1.3 * k;
  return [
    {
      ink: INKS.square,
      sd: (x, y) => sdSquircle(x, y, qx, qy, 1.2 * k, 0.22),
      tint: (x, y) => 0.5 + 0.5 * smooth(-1.4 * k, 1.0 * k, (x - qx) * 0.7 + (y - qy) * 0.7),
    },
    { ink: INKS.ring, sd: (x, y) => Math.abs(sdCircle(x, y, rx, ry, 0.8 * k)) - 0.3 * k, tint: () => 0.95 },
    { ink: INKS.dot, sd: (x, y) => sdCircle(x, y, 2.55 * k, 6.25 * k, 0.36 * k), tint: () => 0.95 },
  ];
}

/** Three sprinkles, each near a shape, never in the middle or the top-right quarter. */
function sprinkles(U: number, V: number, k: number): Shape[] {
  const at: [number, number, number][] = [
    [3.95 * k, 2.0 * k, 1.25],
    [3.75 * k, 5.35 * k, -0.5],
    [U - 4.4 * k, V - 0.9 * k, 0.75],
  ];
  return at.map(([x0, y0, a], i) => {
    const ex = Math.cos(a) * 0.27 * k;
    const ey = Math.sin(a) * 0.27 * k;
    return { ink: INKS.sprinkles[i] as RistrettoName, sd: (x, y) => sdCapsule(x, y, x0 - ex, y0 - ey, x0 + ex, y0 + ey, 0.09 * k), tint: () => 0.95 };
  });
}

/** The poster for a frame U × V units (the short side is 10), in printing order. */
export function layers(U: number, V: number): Layer[] {
  const R = rng(11);
  // a portrait screen: the same anchors, the shapes a little smaller against the width
  const k = U < V ? 0.86 : 1;
  const [dome, stick, twist] = corner(V, k) as [Shape, Shape, Shape];
  const [square, ring, dot] = others(U, V, k) as [Shape, Shape, Shape];
  // the register offsets are drawn in the original's order: dome, stick, twist, lollipop, square, ring, dot, sprinkles
  const shapes = [dome, stick, twist, lollipop(k), square, ring, dot, ...sprinkles(U, V, k)];
  return shapes.map((shape, i) => ({ ...shape, reg: [R.range(-0.03, 0.03), R.range(-0.03, 0.03)], seed: 31 + i * 13 }));
}
