/**
 * icon.json in icons v2 (design.html IC2-1 to IC2-8; decisions.md D1470): `"system": "v2"`, the app's one Ristretto
 * colour (and at most one spark), its tile (milk, the colour, or named paints), and its shapes back to front on the
 * 1024 canvas, with its own 32 and 16 drawings. A shape has one geometry (Nyūhaku's, and `date`: today's day of the
 * month, Calendar's live numeral), a fill or a stroke (or both), each a paint: a colour by its name and step, a top to
 * bottom gradient of two, or one of each for Light and Dark. A group lays shapes under one clip or one turn.
 */

import { type Infer, list, literal, num, obj, optional, refine, type Shape, str, union } from "@dashios/schema";
import { RISTRETTO_NAMES } from "@dashios/ui";

const GEOMETRIES = ["rect", "circle", "ellipse", "poly", "line", "path", "date"] as const;

const numbers = (count: number): Shape<number[]> => refine(list(num()), (value, where) => (value.length === count ? null : `${where} wants ${count} numbers`));
const point = numbers(2);
const points = refine(list(point), (value, where) => (value.length >= 2 ? null : `${where} wants two points or more`));
const pathData = str({ min: 1, pattern: /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/ });

/** A colour as an icon names it (`blue.day`, `blue.night/day`, `blue`, `milk`, `black@0.12`); the palette resolves it. */
const TOKEN = str({ min: 1, max: 40, pattern: /^[a-zA-Z]+(\.[a-z]+(\/[a-z]+)?)?(@(0|1|0?\.\d+))?$/ });
/** One mode's paint: a colour, a top to bottom gradient of two, or none (the shape is not drawn in that mode). */
const MODE_PAINT = union(
  TOKEN,
  refine(list(TOKEN), (value, where) => (value.length === 2 ? null : `${where} is a gradient of two colours, top then foot`)),
);
/** A paint: the same in both modes, or one for Light and one for Dark. */
export const PAINT = union(MODE_PAINT, obj({ light: union(MODE_PAINT, literal("none")), dark: union(MODE_PAINT, literal("none")) }));
export type Paint = Infer<typeof PAINT>;

const SHAPE = obj({
  rect: optional(numbers(4)),
  circle: optional(numbers(3)),
  ellipse: optional(numbers(4)),
  poly: optional(points),
  line: optional(union(points, pathData)),
  path: optional(pathData),
  /** Today's date: [centre x, baseline, height of a digit]. */
  date: optional(numbers(3)),
  corner: optional(union(num(), list(num()), literal("pill"))),
  fill: optional(PAINT),
  stroke: optional(PAINT),
  weight: optional(num({ min: 0.1 })),
  cap: optional(literal("round", "butt")),
  dash: optional(numbers(2)),
  rotate: optional(numbers(3)),
  note: optional(str()),
});
export type V2Shape = Infer<typeof SHAPE>;

/** Why a shape is not one the engine draws, or null. */
function shapeFault(value: V2Shape, where: string): string | null {
  const found = GEOMETRIES.filter((geometry) => value[geometry] !== undefined);
  if (found.length !== 1) return `${where} has ${found.length ? found.join(" and ") : "no geometry"}; a shape has exactly one of ${GEOMETRIES.join(", ")}`;
  const stroked = value.line !== undefined || value.date !== undefined;
  if (stroked && value.fill !== undefined) return `${where} a ${found[0]} is stroked, never filled`;
  if (value.fill === undefined && value.stroke === undefined) return `${where} has neither a fill nor a stroke`;
  if (value.stroke !== undefined && value.weight === undefined) return `${where} a stroke wants its weight`;
  return null;
}

export const V2_SHAPE = refine(SHAPE, shapeFault);

/** Shapes under one clip or one turn (one level: a group holds no group). */
const GROUP = obj({
  group: refine(list(V2_SHAPE), (v, w) => (v.length ? null : `${w} wants one shape or more`)),
  clip: optional(V2_SHAPE),
  rotate: optional(numbers(3)),
  note: optional(str()),
});
export type V2Group = Infer<typeof GROUP>;

export type V2Item = V2Shape | V2Group;
export const isGroup = (item: V2Item): item is V2Group => "group" in item;

const ITEM: Shape<V2Item> = union(GROUP, V2_SHAPE);
const items = refine(list(ITEM), (value, where) => (value.length > 0 ? null : `${where} wants one shape or more`));

const COLOUR_NAME = literal(...RISTRETTO_NAMES);
/** Milk by day and espresso by night; the colour (night to day) by day and espresso by night; or named paints. */
const TILE = union(literal("milk", "colour"), obj({ light: MODE_PAINT, dark: MODE_PAINT }));
export type V2Tile = Infer<typeof TILE>;

export const DASHICON_V2 = obj({
  format: literal("dashicon/1"),
  id: str({ min: 1, pattern: /^[a-z0-9][a-z0-9.-]*$/ }),
  name: str({ min: 1 }),
  idea: str({ min: 1 }),
  system: literal("v2"),
  /** The app's one colour (IC2-2). */
  colour: COLOUR_NAME,
  /** Its one spark, in two shapes at most. */
  spark: optional(COLOUR_NAME),
  /** Welcome's bowl: the brand mark, out of the per-app colour rules (IC2-7). */
  brand: optional(literal(true)),
  /** "agent": one of the agents' apps (as in Nyūhaku). */
  category: optional(literal("agent")),
  tile: TILE,
  shapes: items,
  sizes: obj({ "32": obj({ shapes: items }), "16": obj({ shapes: items }) }),
  symbolic: literal("symbolic.svg"),
});

export type V2Source = Infer<typeof DASHICON_V2>;
