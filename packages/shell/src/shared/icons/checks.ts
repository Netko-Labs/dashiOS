/**
 * The checks every `.dashicon` passes (design.html IC-4: NY-C1 to NY-C6; the Mochi set's `desk/src/dashicon/check.js`).
 * The test runs them over every file (`test/dashicon.test.ts`); `dashi-icons check` prints them.
 *   NY-C1 palette   tile and spark are Ristretto's names (or spark "own"); no hex, no old palette (the reader)
 *   NY-C2 sizes     the 32 and 16 drawings are there, their straight edges on quarter pixels
 *   NY-C3 marks     a cut is 36 wide or more on 1024 (thinner closes up at the Dock's size)
 *   NY-C4 the tile  the drawing, set 12 % larger, stays clear of the tile's edge by 110
 *   NY-C5 a spark   one second colour, in at most two shapes
 *   NY-C6 symbolic  symbolic.svg in `currentColor` only
 * An icons v2 file passes V2-C1 to V2-C6 instead (lib/checks-v2.ts, design.html IC2-8), and NY-C6.
 */

import { checkV2, type V2CheckId } from "./lib/checks-v2.ts";
import type { IconLayer, IconShape } from "./lib/schema.ts";
import { spanOf } from "./lib/span.ts";
import { GLYPH_SCALE } from "./lib/tile.ts";
import type { Dashicon, NyuhakuIcon } from "./types.ts";

export type CheckId = "NY-C1" | "NY-C2" | "NY-C3" | "NY-C4" | "NY-C5" | "NY-C6" | V2CheckId;

export interface CheckResult {
  id: CheckId;
  level: "pass" | "warn" | "fail";
  message: string;
}

const shapesOf = (layer: IconLayer): readonly IconShape[] => layer.back ?? layer.glyph ?? [];

const xsOf = (shape: IconShape): number[] => {
  if (shape.rect) return [shape.rect[0] ?? 0, shape.rect[2] ?? 0];
  if (shape.circle) return [(shape.circle[0] ?? 0) - (shape.circle[2] ?? 0), (shape.circle[0] ?? 0) + (shape.circle[2] ?? 0)];
  if (shape.ellipse) return [(shape.ellipse[0] ?? 0) - (shape.ellipse[2] ?? 0), (shape.ellipse[0] ?? 0) + (shape.ellipse[2] ?? 0)];
  if (shape.poly) return shape.poly.map((p) => p[0] ?? 0);
  if (Array.isArray(shape.line)) return shape.line.map((p) => p[0] ?? 0);
  return [];
};

/** NY-C2: the small drawings' straight edges (rectangles not turned) on quarter pixels. */
function quarterPixels(icon: NyuhakuIcon): CheckResult {
  const off: string[] = [];
  for (const grid of ["32", "16"] as const) {
    for (const layer of icon.sizes[grid].layers) {
      for (const shape of [...shapesOf(layer), ...(layer.marks ?? [])]) {
        if (!shape.rect || shape.rotate) continue;
        for (const n of shape.rect) if (Math.abs(n * 4 - Math.round(n * 4)) > 1e-6) off.push(`${grid}: ${n}`);
      }
    }
  }
  return off.length
    ? { id: "NY-C2", level: "warn", message: `${off.length} straight edges off the quarter pixel (${off.slice(0, 3).join(", ")})` }
    : { id: "NY-C2", level: "pass", message: "32 and 16 drawn on their own grids, straight edges on quarter pixels" };
}

/** NY-C3: no cut thinner than 36 on 1024 (a faded cut, a clearance stroked round a shape and the Trash's lip are kept). */
function cutWidths(icon: NyuhakuIcon): CheckResult {
  const kept = (layer: IconLayer, mark: IconShape): boolean =>
    (mark.weight !== undefined && (mark.poly !== undefined || mark.rect !== undefined)) || (layer.name === "Bin" && typeof mark.line === "string");
  const thin: string[] = [];
  for (const layer of icon.layers) {
    for (const mark of layer.marks ?? []) {
      const width = mark.weight === "glyph" ? 52 : mark.weight;
      if (mark.opacity !== undefined || kept(layer, mark)) continue;
      if (width !== undefined && width < 36) thin.push(`${layer.name} ${width}`);
    }
  }
  return thin.length
    ? { id: "NY-C3", level: "fail", message: `cuts thinner than 36: ${thin.join(", ")}` }
    : { id: "NY-C3", level: "pass", message: "every cut 36 wide or more" };
}

/** NY-C4: the drawing, set 12 % larger, clear of the tile's edge by 110 of 1024. */
function clearOfEdge(icon: NyuhakuIcon): CheckResult {
  const [top, foot] = spanOf(icon.layers);
  const xs = icon.layers.flatMap((layer) => shapesOf(layer).flatMap(xsOf));
  const grown = (v: number): number => 512 + (v - 512) * GLYPH_SCALE;
  const clear = Math.min(grown(Math.min(...xs)), grown(top), 1024 - grown(Math.max(...xs)), 1024 - grown(foot));
  return { id: "NY-C4", level: clear < 110 ? "warn" : "pass", message: `clear of the tile's edge by ${Math.round(clear)} (110 asked)` };
}

/** NY-C5: one spark, in at most two shapes (counted over the three drawings). */
function oneSpark(icon: NyuhakuIcon): CheckResult {
  const all = [...icon.layers, ...icon.sizes["32"].layers, ...icon.sizes["16"].layers];
  const sparks = all.flatMap((layer) => layer.glyph ?? []).filter((shape) => shape.fill === "spark").length / 3;
  const message = icon.spark ? `one spark, ${icon.spark}, in ${sparks} shape${sparks === 1 ? "" : "s"}` : "no spark";
  return { id: "NY-C5", level: sparks > 2 ? "warn" : "pass", message };
}

/** NY-C6: the symbolic drawn in `currentColor` only. */
function symbolic(icon: Dashicon): CheckResult {
  const text = icon.symbolicSvg;
  if (!text.trim()) return { id: "NY-C6", level: "warn", message: "no symbolic.svg" };
  const coloured = /#[0-9a-fA-F]{3,8}/.test(text) || /(fill|stroke)="(?!none|currentColor)/.test(text);
  return coloured
    ? { id: "NY-C6", level: "fail", message: "a colour other than currentColor" }
    : { id: "NY-C6", level: "pass", message: "symbolic.svg, 16 grid, currentColor" };
}

/** Every check on one icon, in order. */
export function checkDashicon(icon: Dashicon): CheckResult[] {
  if (icon.system === "v2") return [...checkV2(icon), symbolic(icon)];
  const palette: CheckResult = { id: "NY-C1", level: "pass", message: `${icon.tile}${icon.spark ? ` + spark ${icon.spark}` : ""}: Ristretto's names, no hex` };
  return [palette, quarterPixels(icon), cutWidths(icon), clearOfEdge(icon), oneSpark(icon), symbolic(icon)];
}
