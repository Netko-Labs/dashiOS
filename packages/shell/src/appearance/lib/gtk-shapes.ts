/**
 * The window's three shapes as GTK draws them for Dashi (M4, D1192; straight
 * on the header bar, no pebble, since D1450): the compositor's measures
 * (crates/dashi-comp/src/render/titlebar/paint.rs) and what GTK 3's and GTK
 * 4's rules share: each control's shape and colour, and the white glyph a
 * reached shape wears, which CSS can't draw (× on close, an arrow out on
 * zoom; the bar is its own), drawn here as a small SVG.
 */

import type { WindowLights } from "@dashios/ui";

/**
 * A circle closes, a bar minimizes, a rounded square zooms (paint.rs
 * `shape`): width, height, and corner radius in px.
 */
export const SHAPES = {
  close: { width: 12, height: 12, radius: 6 },
  minimize: { width: 14, height: 5, radius: 2.5 },
  maximize: { width: 11, height: 11, radius: 3 },
} as const;

export type Control = keyof typeof SHAPES;
export const CONTROLS: readonly Control[] = ["close", "minimize", "maximize"];

/** comp's CONTROL_HOVER_SCALE: the shape reached grows by this much. */
export const HOVER_SCALE = 1.18;

/** A control's colour in a mode, as comp paints it, from the theme (WINDOW_LIGHTS: GTK names zoom "maximize"). */
export const colorOf = (lights: WindowLights, control: Control): string => (control === "maximize" ? lights.zoom : lights[control]);

/** paint.rs `GLYPH_STROKE` and `GLYPH_REACH`: the glyph's stroke, and how far it reaches from the shape's centre (px). */
const GLYPH_STROKE = 1.3;
const GLYPH_REACH = 2.2;
/**
 * paint.rs `ARROW_NUDGE`: the arrow sits this far down and left of the shape's centre once grown (px), since its
 * weight is in its head (D1451). The glyph grows with its shape, so its picture holds it before the growth.
 */
export const ARROW_NUDGE = 0.5;

/**
 * How much a reached shape grows: to whole pixels on each side, the nearest to HOVER_SCALE (a pixel each way for
 * the circle and the square: 14 and 13), so its edges and its glyph's centre land on the pixel grid (D1451).
 */
export function growth(control: Control): number {
  const { width } = SHAPES[control];
  const side = Math.round((width * (HOVER_SCALE - 1)) / 2);
  return (width + 2 * side) / width;
}
/** How many times its size in px an SVG says it is: GTK draws a picture at that size and scales it down, so it stays sharp at 2×. */
const SHARP = 4;

/** A number as an SVG attribute: at most two decimals, none when whole. */
const num = (value: number): string => String(Number(value.toFixed(2)));

/** A theme colour (#RRGGBB or #RRGGBBAA) as SVG attributes: SVG 1.1 has no alpha in a hex colour. */
export function paint(hex: string, kind: "fill" | "stroke"): string {
  const alpha = hex.length === 9 ? Number.parseInt(hex.slice(7, 9), 16) / 255 : 1;
  const opacity = alpha < 1 ? ` ${kind}-opacity="${num(alpha)}"` : "";
  return `${kind}="${hex.slice(0, 7)}"${opacity}`;
}

/** An SVG `width` × `height` px, drawn at SHARP times that so it scales down cleanly. */
export function svg(width: number, height: number, body: string): string {
  const size = `width="${num(width * SHARP)}" height="${num(height * SHARP)}" viewBox="0 0 ${num(width)} ${num(height)}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" ${size}>${body}</svg>`;
}

/**
 * The glyph a reached shape wears, an SVG the size of its shape (it scales
 * with it): × on close, an arrow out (↗) on zoom, its strokes round as comp's;
 * null for the bar, which is its own glyph.
 */
export function glyphSvg(control: Control, colour: string): string | null {
  const { width, height } = SHAPES[control];
  const nudge = control === "maximize" ? ARROW_NUDGE / HOVER_SCALE : 0;
  const [x, y, d] = [width / 2 - nudge, height / 2 + nudge, GLYPH_REACH];
  const strokes: Partial<Record<Control, string>> = {
    close: `M${num(x - d)} ${num(y - d)}L${num(x + d)} ${num(y + d)}M${num(x - d)} ${num(y + d)}L${num(x + d)} ${num(y - d)}`,
    maximize: `M${num(x - d)} ${num(y + d)}L${num(x + d)} ${num(y - d)}M${num(x)} ${num(y - d)}H${num(x + d)}V${num(y)}`,
  };
  const path = strokes[control];
  if (path === undefined) return null;
  const pen = `fill="none" ${paint(colour, "stroke")} stroke-width="${GLYPH_STROKE}" stroke-linecap="round" stroke-linejoin="round"`;
  return svg(width, height, `<path d="${path}" ${pen}/>`);
}
