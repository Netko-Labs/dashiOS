/**
 * The span a glyph's gradient runs over: its top and foot (the Mochi set's `desk/src/dashicon/draw.js`, `spanOf`).
 * Every glyph and back shape but the spark's counts, strokes by their centre line, curves and arcs sampled (an arc's
 * bulge is part of the glyph).
 */

import { rotatePath, shapeD } from "./draw.ts";
import type { IconLayer, IconShape } from "./schema.ts";

const bezier = (ys: number[], pts: readonly number[]): void => {
  for (let k = 1; k <= 16; k++) {
    const u = k / 16;
    const v = 1 - u;
    const [p0 = 0, p1 = 0, p2 = 0, p3 = 0] = pts;
    ys.push(pts.length === 3 ? v * v * p0 + 2 * v * u * p1 + u * u * p2 : v * v * v * p0 + 3 * v * v * u * p1 + 3 * v * u * u * p2 + u * u * u * p3);
  }
};

/** Points along an SVG arc (endpoint form to centre form, SVG 1.1 F.6.5), for its extent. */
function arcYs(x1: number, y1: number, arc: readonly number[]): number[] {
  let [rx = 0, ry = 0] = arc;
  const [, , rotation = 0, large = 0, sweep = 0, x2 = 0, y2 = 0] = arc;
  const p = (rotation * Math.PI) / 180;
  const cp = Math.cos(p);
  const sp = Math.sin(p);
  const dx = (x1 - x2) / 2;
  const dy = (y1 - y2) / 2;
  const X = cp * dx + sp * dy;
  const Y = -sp * dx + cp * dy;
  const lambda = (X * X) / (rx * rx) + (Y * Y) / (ry * ry);
  if (lambda > 1) {
    rx *= Math.sqrt(lambda);
    ry *= Math.sqrt(lambda);
  }
  const num = rx * rx * ry * ry - rx * rx * Y * Y - ry * ry * X * X;
  const den = rx * rx * Y * Y + ry * ry * X * X;
  const co = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
  const cx2 = (co * rx * Y) / ry;
  const cy2 = (-co * ry * X) / rx;
  const cy = sp * cx2 + cp * cy2 + (y1 + y2) / 2;
  const angle = (ux: number, uy: number, vx: number, vy: number): number => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const t1 = angle(1, 0, (X - cx2) / rx, (Y - cy2) / ry);
  let dt = angle((X - cx2) / rx, (Y - cy2) / ry, (-X - cx2) / rx, (-Y - cy2) / ry);
  if (!sweep && dt > 0) dt -= 2 * Math.PI;
  if (sweep && dt < 0) dt += 2 * Math.PI;
  return Array.from({ length: 33 }, (_, k) => {
    const a = t1 + (dt * k) / 32;
    return cy + sp * rx * Math.cos(a) + cp * ry * Math.sin(a);
  });
}

const ARITY: Readonly<Record<string, number>> = { M: 2, L: 2, H: 1, V: 1, Q: 4, C: 6, S: 4, T: 2, A: 7 };

/** The y values a path reaches: its points, its curves and arcs sampled. The files write absolute commands only. */
export function pathYs(d: string): number[] {
  const tokens = d.match(/[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  const ys: number[] = [];
  let command = "M";
  let i = 0;
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  while (i < tokens.length) {
    const token = tokens[i] ?? "";
    if (/[A-Za-z]/.test(token)) {
      command = token;
      i++;
      if (command === "Z" || command === "z") {
        x = sx;
        y = sy;
        continue;
      }
    }
    const upper = command.toUpperCase();
    const n = ARITY[upper];
    if (!n || command !== upper) break;
    const v = tokens.slice(i, (i += n)).map(Number);
    if (upper === "M") {
      x = sx = v[0] ?? 0;
      y = sy = v[1] ?? 0;
      ys.push(y);
      command = "L";
      continue;
    }
    if (upper === "H") {
      x = v[0] ?? 0;
      continue;
    }
    if (upper === "V") {
      y = v[0] ?? 0;
      ys.push(y);
      continue;
    }
    if (upper === "Q") bezier(ys, [y, v[1] ?? 0, v[3] ?? 0]);
    if (upper === "C") bezier(ys, [y, v[1] ?? 0, v[3] ?? 0, v[5] ?? 0]);
    if (upper === "A") ys.push(...arcYs(x, y, v));
    x = v[n - 2] ?? 0;
    y = v[n - 1] ?? 0;
    ys.push(y);
  }
  return ys;
}

/** A shape's top and foot (strokes by their centre line, as Nyūhaku's drawings set their spans). */
function shapeYs(shape: IconShape): number[] {
  if (shape.rotate) return pathYs(rotatePath(shapeD(shape).d, shape.rotate[0] ?? 0, shape.rotate[1] ?? 0, shape.rotate[2] ?? 0));
  if (shape.rect) return [shape.rect[1] ?? 0, shape.rect[3] ?? 0];
  if (shape.circle) return [(shape.circle[1] ?? 0) - (shape.circle[2] ?? 0), (shape.circle[1] ?? 0) + (shape.circle[2] ?? 0)];
  if (shape.ellipse) return [(shape.ellipse[1] ?? 0) - (shape.ellipse[3] ?? 0), (shape.ellipse[1] ?? 0) + (shape.ellipse[3] ?? 0)];
  if (shape.poly) return shape.poly.map((p) => p[1] ?? 0);
  if (shape.line !== undefined) return typeof shape.line === "string" ? pathYs(shape.line) : shape.line.map((p) => p[1] ?? 0);
  return pathYs(shape.path ?? "");
}

/** The span the face's gradient runs over: every glyph and back shape but the spark's. */
export function spanOf(layers: readonly IconLayer[]): [number, number] {
  const ys = layers.flatMap((layer) => (layer.back ?? layer.glyph ?? []).filter((shape) => shape.fill !== "spark").flatMap(shapeYs));
  return [Math.min(...ys), Math.max(...ys)];
}
