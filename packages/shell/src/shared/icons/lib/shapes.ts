/**
 * Nyūhaku's shapes on a grid (1024, or the 32 and 16 drawings'; the Mochi set's `desk/src/nyuhaku/shapes.js`): corners
 * as smooth cubics with handles at 0.6 of the cut-back, which read like the tile's n = 4 superellipse rather than an arc;
 * discs, ellipses and lines; and the tile itself, |x/a|⁴ + |y/a|⁴ = 1 (IC-1).
 */

const f = (value: number): number => +value.toFixed(2);

type Point = readonly [number, number];

/** A closed polygon with rounded corners: one radius for all, or one per corner (0 is sharp). */
export function roundPoly(pts: readonly (readonly number[])[], radius: number | readonly number[]): string {
  const n = pts.length;
  const radii = typeof radius === "number" ? pts.map(() => radius) : radius;
  const at = (i: number): Point => {
    const p = pts[((i % n) + n) % n] ?? [0, 0];
    return [p[0] ?? 0, p[1] ?? 0];
  };
  const corners = pts.map((_, i) => {
    const p = at(i);
    const a = at(i - 1);
    const b = at(i + 1);
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]);
    const lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const k = Math.min(radii[i] ?? 0, la / 2, lb / 2);
    const s: Point = [p[0] + ((a[0] - p[0]) * k) / la, p[1] + ((a[1] - p[1]) * k) / la];
    const e: Point = [p[0] + ((b[0] - p[0]) * k) / lb, p[1] + ((b[1] - p[1]) * k) / lb];
    const c1: Point = [s[0] + (p[0] - s[0]) * 0.6, s[1] + (p[1] - s[1]) * 0.6];
    const c2: Point = [e[0] + (p[0] - e[0]) * 0.6, e[1] + (p[1] - e[1]) * 0.6];
    return { s, c1, c2, e };
  });
  const first = corners[0];
  if (!first) return "";
  let d = `M${f(first.e[0])} ${f(first.e[1])}`;
  for (let i = 1; i <= n; i++) {
    const q = corners[i % n] ?? first;
    d += `L${f(q.s[0])} ${f(q.s[1])}C${f(q.c1[0])} ${f(q.c1[1])} ${f(q.c2[0])} ${f(q.c2[1])} ${f(q.e[0])} ${f(q.e[1])}`;
  }
  return `${d}Z`;
}

/** A rounded rectangle with the same smooth corners. */
export const box = (x0: number, y0: number, x1: number, y1: number, radius: number | readonly number[]): string =>
  roundPoly(
    [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ],
    radius,
  );

export const disc = (cx: number, cy: number, r: number): string =>
  `M${f(cx - r)} ${f(cy)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;

/** An open polyline, for strokes. */
export const line = (pts: readonly (readonly number[])[]): string => `M${pts.map(([x = 0, y = 0]) => `${f(x)} ${f(y)}`).join("L")}`;

export const ellipse = (cx: number, cy: number, rx: number, ry: number): string =>
  `M${f(cx - rx)} ${f(cy)}a${f(rx)} ${f(ry)} 0 1 0 ${f(2 * rx)} 0a${f(rx)} ${f(ry)} 0 1 0 ${f(-2 * rx)} 0Z`;

/** The tile, |x/a|⁴ + |y/a|⁴ = 1, for any centre and half-side `a`. */
export function squircle(cx: number, cy: number, a: number, steps = 720): string {
  const pts: string[] = [];
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * 2 * Math.PI;
    const c = Math.cos(t);
    const s = Math.sin(t);
    pts.push(`${f(cx + a * Math.sign(c) * Math.abs(c) ** 0.5)} ${f(cy + a * Math.sign(s) * Math.abs(s) ** 0.5)}`);
  }
  return `M${pts.join("L")}Z`;
}
