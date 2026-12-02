/**
 * A parsed `.dashicon`'s layers as SVG (the Mochi set's `desk/src/dashicon/draw.js`): each shape as path data in
 * Nyūhaku's own shapes (shapes.ts), so a drawing written as a file draws exactly as one written in code; a turned shape
 * rewritten point by point (no SVG transform: a filtered group that holds a rotation draws softer); the layers back to
 * front as `{ inside, face }`, the soft parts behind the frost and the glyph on the glass with its marks cut through.
 */

import type { IconLayer, IconShape } from "./schema.ts";
import { box, disc, ellipse, line, roundPoly } from "./shapes.ts";

/** The grids a drawing is made on: the 1024 canvas, and the 32 and 16 px drawings (IC-6). */
export type Grid = 1024 | 32 | 16;

/** Nyūhaku's one stroke per grid: 52 on 1024, 2 px at 32, 1 px at 16. */
export const GLYPH_WEIGHT: Readonly<Record<Grid, number>> = { 1024: 52, 32: 2, 16: 1 };

const f = (value: number): number => +(+value).toFixed(3);

/** The paints a drawing is laid in, and how a layer's marks are cut through it. */
export interface Paints {
  /** The glyph's gradient. */
  face: string;
  /** The spark's (empty when the icon has none). */
  spark: string;
  /** The soft part behind the frost. */
  soft: string;
  /** Cut `holes` (black on white) out of `inner`, under the name `name`. */
  cut: (name: string, inner: string, holes: string) => string;
}

/** A shape's outline as path data, and the width it is stroked at (null: filled). */
export function shapeD(shape: IconShape, grid: Grid = 1024): { d: string; width: number | null } {
  const width = shape.weight === "glyph" ? GLYPH_WEIGHT[grid] : (shape.weight ?? null);
  const corner = (sides: readonly number[]): number | readonly number[] => (shape.corner === "pill" ? Math.min(...sides) / 2 : (shape.corner ?? 0));
  if (shape.rect) {
    const [x0 = 0, y0 = 0, x1 = 0, y1 = 0] = shape.rect;
    return { d: box(x0, y0, x1, y1, corner([x1 - x0, y1 - y0])), width };
  }
  if (shape.circle) return { d: disc(shape.circle[0] ?? 0, shape.circle[1] ?? 0, shape.circle[2] ?? 0), width };
  if (shape.ellipse) {
    const [cx = 0, cy = 0, rx = 0, ry = 0] = shape.ellipse;
    return { d: ellipse(cx, cy, rx, ry), width };
  }
  if (shape.poly) return { d: roundPoly(shape.poly, shape.corner === "pill" ? 0 : (shape.corner ?? 0)), width };
  if (shape.line !== undefined) return { d: typeof shape.line === "string" ? shape.line : line(shape.line), width: width ?? GLYPH_WEIGHT[grid] };
  return { d: shape.path ?? "", width };
}

const ARITY: Readonly<Record<string, number>> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7 };

/** Path data turned by `deg` about (cx, cy), every command rewritten (H and V become L, an arc's axis turns with it). */
export function rotatePath(d: string, deg: number, cx: number, cy: number): string {
  const a = (deg * Math.PI) / 180;
  const co = Math.cos(a);
  const si = Math.sin(a);
  const turn = (x: number, y: number): [number, number] => [cx + (x - cx) * co - (y - cy) * si, cy + (x - cx) * si + (y - cy) * co];
  const tokens = d.match(/[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  const out: string[] = [];
  const join = (values: readonly number[]): string => values.map(f).join(" ");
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
      if (/z/i.test(command)) {
        out.push("Z");
        x = sx;
        y = sy;
        continue;
      }
    }
    const upper = command.toUpperCase();
    const relative = command !== upper;
    const values = tokens.slice(i, (i += ARITY[upper] ?? 2)).map(Number);
    if (upper === "H" || upper === "V") {
      const v = values[0] ?? 0;
      const nx = upper === "H" ? (relative ? x + v : v) : x;
      const ny = upper === "V" ? (relative ? y + v : v) : y;
      out.push(`L${join(turn(nx, ny))}`);
      x = nx;
      y = ny;
      continue;
    }
    if (upper === "A") {
      const [rx = 0, ry = 0, axis = 0, large = 0, sweep = 0, ex = 0, ey = 0] = values;
      const end: [number, number] = relative ? [x + ex, y + ey] : [ex, ey];
      out.push(`A${join([rx, ry, axis + deg, large, sweep])} ${join(turn(...end))}`);
      [x, y] = end;
      continue;
    }
    const points: [number, number][] = [];
    for (let k = 0; k < values.length; k += 2) {
      const px = values[k] ?? 0;
      const py = values[k + 1] ?? 0;
      points.push(relative ? [x + px, y + py] : [px, py]);
    }
    out.push(upper + points.map((p) => join(turn(...p))).join(" "));
    [x, y] = points[points.length - 1] ?? [x, y];
    if (upper === "M") {
      sx = x;
      sy = y;
      command = relative ? "l" : "L";
    }
  }
  return out.join("");
}

/** One shape as SVG in `paint` (a hole: black). Its opacity is the fill's, or the stroke's for a stroked shape. */
export function shapeElement(shape: IconShape, grid: Grid, paint: string): string {
  const outline = shapeD(shape, grid);
  const d = shape.rotate ? rotatePath(outline.d, shape.rotate[0] ?? 0, shape.rotate[1] ?? 0, shape.rotate[2] ?? 0) : outline.d;
  const width = outline.width;
  const opacity = shape.opacity !== undefined && shape.opacity < 1 ? ` ${width ? "stroke" : "fill"}-opacity="${f(shape.opacity)}"` : "";
  return width
    ? `<path d="${d}" fill="none" stroke="${paint}" stroke-width="${f(width)}" stroke-linecap="round" stroke-linejoin="round"${opacity}/>`
    : `<path d="${d}" fill="${paint}"${opacity}/>`;
}

/** The mask's two paints: what stays, and a hole. */
export const KEEP = "white";
export const HOLE = "black";

/** Everything outside `clip` as one hole (even-odd), so a clip rides on the cut's mask like any mark. */
const outside = (clip: IconShape, grid: Grid): string =>
  `<path d="M${-grid} ${-grid}H${2 * grid}V${2 * grid}H${-grid}Z${shapeD(clip, grid).d}" fill="${HOLE}" fill-rule="evenodd"/>`;

/** A drawing's layers on a grid, in `paints`: the soft parts (`inside`, behind the frost) and the glyph (`face`). */
export function layersSvg(layers: readonly IconLayer[], grid: Grid, paints: Paints): { inside: string; face: string } {
  let inside = "";
  let face = "";
  layers.forEach((layer, index) => {
    if (layer.back) {
      inside += layer.back.map((shape) => shapeElement(shape, grid, shape.fill === "paper" ? KEEP : paints.soft)).join("");
      return;
    }
    const inner = (layer.glyph ?? []).map((shape) => shapeElement(shape, grid, shape.fill === "spark" ? paints.spark : paints.face)).join("");
    const holes = (layer.marks ?? []).map((shape) => shapeElement(shape, grid, HOLE)).join("") + (layer.clip ? outside(layer.clip, grid) : "");
    face += holes ? paints.cut(`L${index}`, inner, holes) : inner;
  });
  return { inside, face };
}
