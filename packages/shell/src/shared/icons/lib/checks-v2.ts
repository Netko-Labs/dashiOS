/**
 * The checks an icons v2 file passes (design.html IC2-8; the guidelines v2 a machine can read). The reader already
 * refused hex and any colour the palette doesn't resolve; these read what is drawn:
 *   V2-C1 one colour   only the icon's own colour's ramp and the neutrals, plus its spark (Welcome's bowl is the brand)
 *   V2-C2 a spark      its second colour in two shapes at most
 *   V2-C3 soft         one gradient per surface at most: a shape's fill and stroke are never both gradients
 *   V2-C4 bold at 32   the 32 and 16 drawings hold no line thinner than 22 on 1024; thinner lines stay at 1024 only
 *   V2-C5 safe area    a shape that doesn't bleed to the tile's edge stays inside the 768 safe area
 *   V2-C6 sizes        the 32 and 16 drawings' straight edges on quarter pixels
 */

import type { V2Icon } from "../types.ts";
import type { Grid } from "./draw.ts";
import { isGroup, type Paint, type V2Item, type V2Shape } from "./schema-v2.ts";
import { boundsOf } from "./v2-bounds.ts";
import { modePaint } from "./v2-draw.ts";
import { coloursOf, shapesIn } from "./v2-palette.ts";

export type V2CheckId = "V2-C1" | "V2-C2" | "V2-C3" | "V2-C4" | "V2-C5" | "V2-C6";

export interface V2CheckResult {
  id: V2CheckId;
  level: "pass" | "warn" | "fail";
  message: string;
}

/** The thinnest a line may be in the small drawings, on 1024 (IC2-6). */
export const DETAIL_MIN = 22;
/** The 768 safe area on 1024, and the tile's edge a surface bleeds to. */
export const SAFE = [128, 896] as const;
export const EDGE = [64, 960] as const;

const drawings = (icon: V2Icon): Array<[Grid, readonly V2Item[]]> => [
  [1024, icon.shapes],
  [32, icon.sizes["32"].shapes],
  [16, icon.sizes["16"].shapes],
];

/** V2-C1: every colour the drawings name is the icon's own or its spark. */
function oneColour(icon: V2Icon): V2CheckResult {
  const allowed = new Set([icon.colour, ...(icon.spark ? [icon.spark] : [])]);
  const borrowed = new Set(drawings(icon).flatMap(([, items]) => shapesIn(items).flatMap((shape) => [...coloursOf(shape)].filter((c) => !allowed.has(c)))));
  const own = `${icon.colour}${icon.spark ? ` + spark ${icon.spark}` : ""}`;
  if (borrowed.size === 0) return { id: "V2-C1", level: "pass", message: `${own}, named, no hex` };
  if (icon.brand) return { id: "V2-C1", level: "pass", message: `the brand mark: ${own}, ${[...borrowed].join(", ")}` };
  return { id: "V2-C1", level: "fail", message: `borrowed colour: ${[...borrowed].join(", ")} (only ${own})` };
}

/** V2-C2: the spark in two shapes at most, in each drawing. */
function sparkShapes(icon: V2Icon): V2CheckResult {
  const spark = icon.spark;
  if (!spark) return { id: "V2-C2", level: "pass", message: "no spark" };
  const most = Math.max(...drawings(icon).map(([, items]) => shapesIn(items).filter((shape) => coloursOf(shape).has(spark)).length));
  return { id: "V2-C2", level: most > 2 ? "fail" : "pass", message: `the spark, ${spark}, in ${most} shape${most === 1 ? "" : "s"}` };
}

const isGradient = (paint: Paint | undefined): boolean =>
  paint !== undefined && (["light", "dark"] as const).some((mode) => Array.isArray(modePaint(paint, mode)));

/** V2-C3: one gradient per surface. */
function soft(icon: V2Icon): V2CheckResult {
  const twice = drawings(icon)
    .flatMap(([, items]) => shapesIn(items))
    .filter((shape) => isGradient(shape.fill) && isGradient(shape.stroke)).length;
  return twice
    ? { id: "V2-C3", level: "fail", message: `${twice} shapes with two gradients` }
    : { id: "V2-C3", level: "pass", message: "one gradient per surface at most" };
}

/** V2-C4: no line under 22 on 1024 in the small drawings. */
function boldAt32(icon: V2Icon): V2CheckResult {
  const thin: string[] = [];
  let fine = 0;
  for (const [grid, items] of drawings(icon)) {
    for (const shape of shapesIn(items)) {
      if (!shape.stroke || shape.weight === undefined) continue;
      const on1024 = (shape.weight * 1024) / grid;
      if (on1024 >= DETAIL_MIN - 1e-6) continue;
      if (grid === 1024) fine++;
      else thin.push(`${grid}: ${shape.weight}`);
    }
  }
  if (thin.length) return { id: "V2-C4", level: "fail", message: `lines thinner than 22 on 1024 in the small drawings (${thin.slice(0, 3).join(", ")})` };
  return { id: "V2-C4", level: "pass", message: `bold at 32; ${fine} fine line${fine === 1 ? "" : "s"} kept to 1024` };
}

/** Whether a box reaches the tile's edge on a side (a surface that bleeds). */
const bleeds = ([x0, y0, x1, y1]: readonly number[]): boolean => (x0 ?? 0) <= EDGE[0] || (y0 ?? 0) <= EDGE[0] || (x1 ?? 0) >= EDGE[1] || (y1 ?? 0) >= EDGE[1];

/** V2-C5: what doesn't bleed stays inside the safe area. */
function safeArea(icon: V2Icon): V2CheckResult {
  const out: string[] = [];
  const look = (shape: V2Shape, turn?: readonly number[]): void => {
    const box = boundsOf(shape, turn);
    if (bleeds(box)) return;
    const [x0, y0, x1, y1] = box;
    if (x0 < SAFE[0] - 0.5 || y0 < SAFE[0] - 0.5 || x1 > SAFE[1] + 0.5 || y1 > SAFE[1] + 0.5) out.push(box.map((v) => Math.round(v)).join(" "));
  };
  for (const item of icon.shapes) {
    if (isGroup(item)) for (const shape of item.group) look(shape, item.rotate);
    else look(item);
  }
  return out.length
    ? { id: "V2-C5", level: "warn", message: `${out.length} shapes outside the safe area (${out.slice(0, 2).join("; ")})` }
    : { id: "V2-C5", level: "pass", message: "inside the 768 safe area, or bleeding to the edge" };
}

/** V2-C6: the small drawings' straight edges on quarter pixels. */
function quarterPixels(icon: V2Icon): V2CheckResult {
  const off = drawings(icon)
    .filter(([grid]) => grid !== 1024)
    .flatMap(([grid, items]) => shapesIn(items).flatMap((shape) => (shape.rect && !shape.rotate ? shape.rect.map((n) => [grid, n] as const) : [])))
    .filter(([, n]) => Math.abs(n * 4 - Math.round(n * 4)) > 1e-6);
  return off.length
    ? { id: "V2-C6", level: "warn", message: `${off.length} straight edges off the quarter pixel` }
    : { id: "V2-C6", level: "pass", message: "32 and 16 drawn on their own grids, straight edges on quarter pixels" };
}

/** Every v2 check on one icon, in order. */
export function checkV2(icon: V2Icon): V2CheckResult[] {
  return [oneColour(icon), sparkShapes(icon), soft(icon), boldAt32(icon), safeArea(icon), quarterPixels(icon)];
}
