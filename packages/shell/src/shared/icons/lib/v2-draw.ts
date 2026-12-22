/**
 * An icons v2 drawing as SVG (design.html IC2-1 to IC2-6): each paint resolved from the palette for the mode (a colour
 * by its name and step, at its alpha; a gradient of two, top to foot of its shape), each shape in Nyūhaku's own
 * geometry (shapes.ts), turned by an SVG transform (no filter here to soften it), and a group under its clip.
 */

import { paintColour } from "@dashios/ui";
import { type Grid, shapeD } from "./draw.ts";
import { numeralPath } from "./numerals.ts";
import type { IconShape } from "./schema.ts";
import { isGroup, type Paint, type V2Item, type V2Shape, type V2Tile } from "./schema-v2.ts";
import type { IconMode } from "./tones.ts";

const f = (value: number): number => +value.toFixed(3);

/** One drawing's mode, its ids' prefix, and the defs (gradients, clips) its shapes ask for. */
export interface V2Context {
  mode: IconMode;
  uid: string;
  defs: string[];
  /** Today's day of the month, for a `date` shape. */
  day: number;
}

/** One mode's paint, or null when the shape is not drawn in it. */
export function modePaint(paint: Paint, mode: IconMode): string | readonly string[] | null {
  if (typeof paint === "string" || Array.isArray(paint)) return paint;
  if (typeof paint !== "object" || paint === null || !("light" in paint)) return null;
  const chosen = paint[mode];
  return chosen === "none" ? null : chosen;
}

/** A colour's SVG value and alpha (black when it names nothing: the reader refuses that file first). */
function colourOf(token: string, mode: IconMode): { value: string; alpha: number } {
  const read = paintColour(token, mode);
  return read ? { value: read.hex, alpha: read.alpha } : { value: "black", alpha: 1 };
}

/** `fill` or `stroke`'s attributes for a paint in the context's mode, or null when it is none there. */
export function paintAttrs(kind: "fill" | "stroke", paint: Paint, ctx: V2Context): string | null {
  const chosen = modePaint(paint, ctx.mode);
  if (chosen === null) return null;
  if (typeof chosen === "string") {
    const { value, alpha } = colourOf(chosen, ctx.mode);
    return `${kind}="${value}"${alpha < 1 ? ` ${kind}-opacity="${f(alpha)}"` : ""}`;
  }
  const id = `${ctx.uid}-g${ctx.defs.length}`;
  const stops = chosen.map((token, i) => {
    const { value, alpha } = colourOf(token, ctx.mode);
    return `<stop offset="${i}" stop-color="${value}"${alpha < 1 ? ` stop-opacity="${f(alpha)}"` : ""}/>`;
  });
  ctx.defs.push(`<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.join("")}</linearGradient>`);
  return `${kind}="url(#${id})"`;
}

/** A shape's outline as path data on its grid. */
function outlineOf(shape: V2Shape, grid: Grid, ctx: V2Context): string {
  if (shape.date) {
    const [cx = 512, baseline = 0, height = 0] = shape.date;
    return numeralPath(String(ctx.day), cx, baseline, height, shape.weight ?? 0);
  }
  const geometry: IconShape = {
    ...(shape.rect ? { rect: shape.rect } : {}),
    ...(shape.circle ? { circle: shape.circle } : {}),
    ...(shape.ellipse ? { ellipse: shape.ellipse } : {}),
    ...(shape.poly ? { poly: shape.poly } : {}),
    ...(shape.line !== undefined ? { line: shape.line } : {}),
    ...(shape.path ? { path: shape.path } : {}),
    ...(shape.corner !== undefined ? { corner: shape.corner } : {}),
  };
  return shapeD(geometry, grid).d;
}

const turn = (rotate: readonly number[] | undefined): string =>
  rotate ? ` transform="rotate(${f(rotate[0] ?? 0)} ${f(rotate[1] ?? 0)} ${f(rotate[2] ?? 0)})"` : "";

/** One shape as SVG, or nothing when neither its fill nor its stroke is drawn in this mode. */
export function v2ShapeSvg(shape: V2Shape, grid: Grid, ctx: V2Context): string {
  const fill = shape.fill ? paintAttrs("fill", shape.fill, ctx) : null;
  const stroke = shape.stroke ? paintAttrs("stroke", shape.stroke, ctx) : null;
  if (fill === null && stroke === null) return "";
  const lines =
    stroke === null
      ? ""
      : ` ${stroke} stroke-width="${f(shape.weight ?? 1)}" stroke-linecap="${shape.cap ?? "round"}" stroke-linejoin="round"` +
        (shape.dash ? ` stroke-dasharray="${f(shape.dash[0] ?? 0)} ${f(shape.dash[1] ?? 0)}"` : "");
  return `<path d="${outlineOf(shape, grid, ctx)}" ${fill ?? 'fill="none"'}${lines}${turn(shape.rotate)}/>`;
}

/** A drawing's items back to front. */
export function v2ItemsSvg(items: readonly V2Item[], grid: Grid, ctx: V2Context): string {
  return items
    .map((item) => {
      if (!isGroup(item)) return v2ShapeSvg(item, grid, ctx);
      const inner = item.group.map((shape) => v2ShapeSvg(shape, grid, ctx)).join("");
      let clip = "";
      if (item.clip) {
        const id = `${ctx.uid}-c${ctx.defs.length}`;
        ctx.defs.push(`<clipPath id="${id}"><path d="${outlineOf(item.clip, grid, ctx)}"${turn(item.clip.rotate)}/></clipPath>`);
        clip = ` clip-path="url(#${id})"`;
      }
      return `<g${turn(item.rotate)}><g${clip}>${inner}</g></g>`;
    })
    .join("");
}

/** The tile's paint by mode: milk (espresso by night), the colour night to day (espresso by night), or its own. */
export function tilePaint(tile: V2Tile, colour: string): Paint {
  const night: [string, string] = ["espresso", "espressoDeep"];
  if (tile === "milk") return { light: ["milk", "milkShade"], dark: night };
  if (tile === "colour") return { light: [`${colour}.night`, `${colour}.day`], dark: night };
  return tile;
}
