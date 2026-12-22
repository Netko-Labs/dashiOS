/**
 * Magnification (DK-6, decisions.md D800): the icon under the pointer grows
 * to `GLASS.dock.magnify.peak` and its two neighbours to `.neighbour`,
 * lifted by up to `.lift`, and the row widens with them. Metal tells a view
 * only that the pointer is over it (`onHoverChange`), not where, so the
 * growth goes by icon, as frost-objects board 05 draws it: one peak, two
 * neighbours. The icon under the pointer keeps its centre where it was (its
 * neighbours grow alike on both sides), so a press lands on the icon drawn
 * under the pointer. Each icon's scale eases to its new target over
 * `MAGNIFY_MS` (ease-out, never past it) from wherever it is, so the row
 * never snaps (D1416; magnify-motion.ts steps it). Off by setting, under
 * Reduce Motion (MO-3), and while a drag or a menu is open.
 */

import { CURVE, GLASS, MOTION } from "@dashios/ui";

const { peak, neighbour, lift } = GLASS.dock.magnify;

/** How long an icon takes to reach its new scale: 120 ms, ease-out. */
export const MAGNIFY_MS = MOTION.quick;

/** How one icon is drawn: its scale and how far it rises above its place. */
export interface Magnified {
  scale: number;
  lift: number;
}

export const AT_REST: Magnified = { scale: 1, lift: 0 };

/** Icon `index`'s scale while the icon at `hovered` (null: none) is under the pointer. */
export function targetScale(index: number, hovered: number | null): number {
  if (hovered === null) return 1;
  const away = Math.abs(index - hovered);
  if (away === 0) return peak;
  return away === 1 ? neighbour : 1;
}

/** How an icon at `scale` is drawn: it rises in step with its growth, `lift` at the peak. */
export const lookOf = (scale: number): Magnified => (scale === 1 ? AT_REST : { scale, lift: Math.round((lift * (scale - 1)) / (peak - 1)) });

/** Icon `index`'s look while the icon at `hovered` (null: none) is under the pointer, once it has settled. */
export const magnified = (index: number, hovered: number | null): Magnified => lookOf(targetScale(index, hovered));

/** Every icon's scale, `count` of them, while the icon at `hovered` is under the pointer. */
export const targetScales = (count: number, hovered: number | null): number[] => Array.from({ length: count }, (_, index) => targetScale(index, hovered));

/** The scales `t` (0..1) of the way from `from` to `to`, eased out; an icon new to the row starts at rest. */
export function easedScales(from: readonly number[], to: readonly number[], t: number): number[] {
  const k = CURVE.out(Math.min(Math.max(t, 0), 1));
  return to.map((target, index) => {
    const start = from[index] ?? 1;
    return t >= 1 ? target : start + (target - start) * k;
  });
}

/** The size of an icon `base` points at rest, magnified: whole points, so the row never lands between pixels. */
export const magnifiedSize = (base: number, look: Magnified): number => Math.round(base * look.scale);

/** The largest side an icon `base` points at rest is drawn at: its picture is drawn once for this and scaled (D1414). */
export const pictureSide = (base: number): number => magnifiedSize(base, { scale: peak, lift });

/** How much taller than at rest the tallest magnified icon reaches, lift included: the room the Dock's surface keeps above its panel. */
export function magnifyHeadroom(base: number): number {
  return magnifiedSize(base, { scale: peak, lift }) - base + lift;
}
