/**
 * The colours an icons v2 file names (design.html IC2-2, IC2-8): every paint in it, walked, and read by the palette in
 * both modes. The reader refuses a name the palette doesn't resolve; the checks count which colours a drawing uses.
 */

import { paintColour, type RistrettoName } from "@dashios/ui";
import { isGroup, type Paint, type V2Item, type V2Shape, type V2Source } from "./schema-v2.ts";
import { tilePaint } from "./v2-draw.ts";

/** Every colour name in one paint, both modes. */
export function tokensOf(paint: Paint): string[] {
  if (typeof paint === "string") return [paint];
  if (Array.isArray(paint)) return [...paint];
  if (typeof paint !== "object" || paint === null || !("light" in paint)) return [];
  return [paint.light, paint.dark].flatMap((each) => (each === "none" ? [] : typeof each === "string" ? [each] : [...each]));
}

/** Every shape of a drawing, groups opened, clips left out (a clip is not painted). */
export const shapesIn = (items: readonly V2Item[]): V2Shape[] => items.flatMap((item) => (isGroup(item) ? item.group : [item]));

/** The paints of a shape. */
export const paintsOf = (shape: V2Shape): Paint[] => [shape.fill, shape.stroke].filter((each): each is Paint => each !== undefined);

/** The Ristretto colours (not the neutrals) a shape is painted in. */
export function coloursOf(shape: V2Shape): Set<RistrettoName> {
  const found = new Set<RistrettoName>();
  for (const token of paintsOf(shape).flatMap(tokensOf)) {
    const colour = paintColour(token, "light")?.colour;
    if (colour) found.add(colour);
  }
  return found;
}

/** Why a v2 file's colours are not the palette's, or null. */
export function v2PaletteFault(icon: V2Source, where: string): string | null {
  if (icon.spark !== undefined && icon.spark === icon.colour) return `${where} spark: is the icon's own colour`;
  const drawings = [icon.shapes, icon.sizes["32"].shapes, icon.sizes["16"].shapes];
  const paints = [tilePaint(icon.tile, icon.colour), ...drawings.flatMap((items) => shapesIn(items).flatMap(paintsOf))];
  for (const token of paints.flatMap(tokensOf)) {
    if (!paintColour(token, "light")) return `${where} names "${token}", which is no Ristretto colour and step, nor an icon neutral`;
  }
  return null;
}
