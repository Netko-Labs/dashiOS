/**
 * icon.json's shapes (design.html IC-4; the Mochi set's `desk/src/dashicon/format.js`, as @dashios/schema): format
 * `dashicon/1`, its names, the colours it wears by Ristretto's names, its layers back to front, its own 32 and 16
 * drawings and its symbolic. A shape has exactly one geometry (rect, circle, ellipse, poly, line, path) and may take
 * corner, weight, fill, opacity and rotate. What a layer's kind allows (a back's fills, a glyph's, a mark's none) is
 * checked by the layer.
 */

import { type Infer, list, literal, num, obj, optional, refine, type Shape, str, union } from "@dashios/schema";
import { RISTRETTO_NAMES } from "@dashios/ui";

const GEOMETRIES = ["rect", "circle", "ellipse", "poly", "line", "path"] as const;

const numbers = (count: number): Shape<number[]> => refine(list(num()), (value, where) => (value.length === count ? null : `${where} wants ${count} numbers`));
const point = numbers(2);
const points = refine(list(point), (value, where) => (value.length >= 2 ? null : `${where} wants two points or more`));
/** SVG path data, absolute or relative commands and numbers only. */
const pathData = str({ min: 1, pattern: /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/ });

const SHAPE = obj({
  rect: optional(numbers(4)),
  circle: optional(numbers(3)),
  ellipse: optional(numbers(4)),
  poly: optional(points),
  line: optional(union(points, pathData)),
  path: optional(pathData),
  corner: optional(union(num(), list(num()), literal("pill"))),
  weight: optional(union(num(), literal("glyph"))),
  fill: optional(literal("soft", "paper", "glyph", "spark")),
  opacity: optional(refine(num({ max: 1 }), (value, where) => (value > 0 ? null : `${where} is a number over 0, at most 1`))),
  rotate: optional(numbers(3)),
  note: optional(str()),
});

/** One shape of a drawing. */
export type IconShape = Infer<typeof SHAPE>;

/** A shape with exactly one geometry. */
export const ICON_SHAPE = refine(SHAPE, (value, where) => {
  const found = GEOMETRIES.filter((geometry) => value[geometry] !== undefined);
  if (found.length === 1) return null;
  const said = found.length ? found.join(" and ") : "no geometry";
  return `${where} has ${said}; a shape has exactly one of ${GEOMETRIES.join(", ")}`;
});

const shapes = refine(list(ICON_SHAPE), (value, where) => (value.length > 0 ? null : `${where} wants one shape or more`));

/** Behind the frost (Nyūhaku's soft part, or paper) or printed on the glass (its marks cut through it). */
const LAYER = obj({ name: str({ min: 1 }), back: optional(shapes), glyph: optional(shapes), marks: optional(list(ICON_SHAPE)), clip: optional(ICON_SHAPE) });

const FILLS = { back: ["soft", "paper"], glyph: ["glyph", "spark"] } as const;

/** Why a layer is not one the engine draws, or null. */
function layerFault(layer: Infer<typeof LAYER>, where: string): string | null {
  const kinds = (["back", "glyph"] as const).filter((kind) => layer[kind] !== undefined);
  if (kinds.length !== 1) return `${where} is either a back layer or a glyph layer`;
  const kind = kinds[0] ?? "glyph";
  if (kind === "back" && (layer.marks !== undefined || layer.clip !== undefined)) return `${where} a back layer has no marks and no clip`;
  const allowed: readonly string[] = FILLS[kind];
  const wrong = (layer[kind] ?? []).findIndex((each) => each.fill !== undefined && !allowed.includes(each.fill));
  if (wrong >= 0) return `${where}.${kind}[${wrong}].fill is not ${allowed.join(" or ")}`;
  const filledMark = [...(layer.marks ?? []), ...(layer.clip ? [layer.clip] : [])].some((each) => each.fill !== undefined);
  return filledMark ? `${where} a mark is cut through: it has no fill` : null;
}

export const ICON_LAYER = refine(LAYER, layerFault);
export type IconLayer = Infer<typeof ICON_LAYER>;

const layers = refine(list(ICON_LAYER), (value, where) => (value.length > 0 ? null : `${where} wants one layer or more`));

/** A colour by Ristretto's name. */
const COLOUR_NAME = literal(...RISTRETTO_NAMES);

export const DASHICON = obj({
  format: literal("dashicon/1"),
  id: str({ min: 1, pattern: /^[a-z0-9][a-z0-9.-]*$/ }),
  name: str({ min: 1 }),
  idea: str({ min: 1 }),
  system: literal("nyuhaku"),
  tile: COLOUR_NAME,
  spark: optional(union(COLOUR_NAME, literal("own"))),
  /** "agent": one of the agents' apps (Agents, Voice, the harnesses). */
  category: optional(literal("agent")),
  layers,
  sizes: obj({ "32": obj({ layers }), "16": obj({ layers }) }),
  symbolic: literal("symbolic.svg"),
});

/** icon.json, parsed. */
export type DashiconSource = Infer<typeof DASHICON>;
