/**
 * Where an icons v2 shape reaches on its grid (for IC2-1's safe area): its points (a curve's control points stand for
 * it, so the box is a little generous), turned with it, widened by half its stroke.
 */

import { numeralPath } from "./numerals.ts";
import type { V2Shape } from "./schema-v2.ts";

type Point = [number, number];

/** A box: left, top, right, bottom. */
export type Box = [number, number, number, number];

const ARITY: Readonly<Record<string, number>> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2 };

/** The points path data names (control points included), relative commands made absolute; arcs are not read. */
export function pathPoints(d: string): Point[] {
  const tokens = d.match(/[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  const out: Point[] = [];
  let command = "M";
  let [x, y, sx, sy] = [0, 0, 0, 0];
  let i = 0;
  while (i < tokens.length) {
    const token = tokens[i] ?? "";
    if (/[A-Za-z]/.test(token)) {
      command = token;
      i++;
      if (/z/i.test(command)) [x, y] = [sx, sy];
      continue;
    }
    const upper = command.toUpperCase();
    const n = ARITY[upper];
    if (!n) break;
    const relative = command !== upper;
    const v = tokens.slice(i, (i += n)).map(Number);
    if (upper === "H") x = (relative ? x : 0) + (v[0] ?? 0);
    else if (upper === "V") y = (relative ? y : 0) + (v[0] ?? 0);
    else {
      for (let k = 0; k < n; k += 2) out.push([(relative ? x : 0) + (v[k] ?? 0), (relative ? y : 0) + (v[k + 1] ?? 0)]);
      [x, y] = out[out.length - 1] ?? [x, y];
    }
    if (upper === "H" || upper === "V") out.push([x, y]);
    if (upper === "M") {
      [sx, sy] = [x, y];
      command = relative ? "l" : "L";
    }
  }
  return out;
}

/** A shape's own points, before any turn. */
function pointsOf(shape: V2Shape): Point[] {
  if (shape.rect) {
    const [x0 = 0, y0 = 0, x1 = 0, y1 = 0] = shape.rect;
    return [
      [x0, y0],
      [x1, y1],
      [x0, y1],
      [x1, y0],
    ];
  }
  const round = shape.circle ? [shape.circle[0], shape.circle[1], shape.circle[2], shape.circle[2]] : shape.ellipse;
  if (round) {
    const [cx = 0, cy = 0, rx = 0, ry = 0] = round;
    return [
      [cx - rx, cy - ry],
      [cx + rx, cy + ry],
    ];
  }
  if (shape.poly) return shape.poly.map(([px = 0, py = 0]) => [px, py]);
  if (Array.isArray(shape.line)) return shape.line.map(([px = 0, py = 0]) => [px, py]);
  if (shape.date) {
    const [cx = 512, baseline = 0, height = 0] = shape.date;
    return pathPoints(numeralPath("28", cx, baseline, height, shape.weight ?? 0));
  }
  return pathPoints(typeof shape.line === "string" ? shape.line : (shape.path ?? ""));
}

/** Points turned by [deg, cx, cy]. */
export function turned(points: readonly Point[], rotate: readonly number[] | undefined): Point[] {
  if (!rotate) return [...points];
  const [deg = 0, cx = 0, cy = 0] = rotate;
  const a = (deg * Math.PI) / 180;
  return points.map(([x, y]) => [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)]);
}

/** Where a shape reaches, turned by its own turn and then its group's, widened by half its stroke. */
export function boundsOf(shape: V2Shape, groupTurn?: readonly number[]): Box {
  const points = turned(turned(pointsOf(shape), shape.rotate), groupTurn);
  const half = shape.stroke ? (shape.weight ?? 0) / 2 : 0;
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return [Math.min(...xs) - half, Math.min(...ys) - half, Math.max(...xs) + half, Math.max(...ys) + half];
}
