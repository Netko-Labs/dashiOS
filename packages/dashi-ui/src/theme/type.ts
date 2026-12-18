/**
 * Type at the person's text size (Settings › Appearance › Text size; TY-3):
 * every TYPE role multiplied by one factor, through one reader, so a
 * window's words and the rows that hold them grow together. The launcher's
 * measures and Dashi's own windows read it alike.
 */

import { TYPE, type TypeRole, type TypeSet } from "./measures.ts";
import { DEFAULT_TEXT_SIZE, scaled, useTextSize } from "./text-size.ts";

/** A size at text size `factor`, to the half point (the panel row's halves stay halves at 1). */
export function scaleType(px: number, factor: number): number {
  return Math.round(px * factor * 2) / 2;
}

const scaleRole = (role: TypeRole, factor: number): TypeRole => ({ size: scaleType(role.size, factor), line: scaleType(role.line, factor) });

const scaleMap = <K extends string>(roles: Readonly<Record<K, TypeRole>>, factor: number): Record<K, TypeRole> =>
  Object.fromEntries(Object.entries<TypeRole>(roles).map(([name, each]) => [name, scaleRole(each, factor)])) as Record<K, TypeRole>;

const cache = new Map<number, TypeSet>();

/** Every TYPE role at text size `factor` (1 is TYPE itself). */
export function typeAt(factor: number): TypeSet {
  if (factor === DEFAULT_TEXT_SIZE) return TYPE;
  const hit = cache.get(factor);
  if (hit) return hit;
  const { panel, widget, ...app } = TYPE;
  const scaled: TypeSet = { ...scaleMap(app, factor), panel: scaleMap(panel, factor), widget: scaleMap(widget, factor) };
  cache.set(factor, scaled);
  return scaled;
}

/** TYPE at the text size in use; repaints the caller when it changes. */
export function useType(): TypeSet {
  return typeAt(useTextSize());
}

/** What a control reads at the text size in use: its type, and `at`, a row's measure grown with it (whole points). */
export interface TextScale {
  type: TypeSet;
  at: (px: number) => number;
}

/**
 * The one reader for a control (TY-3, D1165): its words at the text size in use and the rows that hold them grown by
 * the same factor, so nothing is clipped at Largest; repaints the caller when it changes.
 */
export function useTextScale(): TextScale {
  return textScaleAt(useTextSize());
}

/** The type and the measures at text size `size` (a surface's builder, called while its root repaints on a change). */
export function textScaleAt(size: number): TextScale {
  return { type: typeAt(size), at: (px) => scaled(px, size) };
}
