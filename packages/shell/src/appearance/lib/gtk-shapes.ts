/**
 * The window's three shapes as GTK draws them for Dashi (M4, D1192): the
 * compositor's measures (crates/dashi-comp/src/render/titlebar/paint.rs) and
 * what GTK 3's and GTK 4's rules share: each control's shape and colour, and
 * the white glyph a reached shape wears, which CSS can't draw (× on close, an
 * arrow out on zoom; the bar is its own), drawn here as a small SVG.
 */

import type { WindowLights } from "@dashi/ui";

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
  const [x, y, d] = [width / 2, height / 2, GLYPH_REACH];
  const strokes: Partial<Record<Control, string>> = {
    close: `M${num(x - d)} ${num(y - d)}L${num(x + d)} ${num(y + d)}M${num(x - d)} ${num(y + d)}L${num(x + d)} ${num(y - d)}`,
    maximize: `M${num(x - d)} ${num(y + d)}L${num(x + d)} ${num(y - d)}M${num(x)} ${num(y - d)}H${num(x + d)}V${num(y)}`,
  };
  const path = strokes[control];
  if (path === undefined) return null;
  const pen = `fill="none" ${paint(colour, "stroke")} stroke-width="${GLYPH_STROKE}" stroke-linecap="round" stroke-linejoin="round"`;
  return svg(width, height, `<path d="${path}" ${pen}/>`);
}

/**
 * The pebble the shapes sleep in (paint.rs `PEBBLE`): 64 × 22, a pill, 8 px
 * in; `body` is how long its body picture is drawn (`pebbleParts`), more than
 * three shapes need, so its right end is never seen.
 */
export const PEBBLE = { width: 64, height: 22, left: 8, body: 128 } as const;

/**
 * The pebble as an SVG, for GTK 3, whose header bar has no node of its size
 * to dress: its fill (half there behind a window not in front, as paint.rs's
 * palette halves it) and its edge, a hairline inside it (comp's `rounded_ring`).
 */
export function pebbleSvg(fill: string, edge: string, behind: boolean): string {
  const { width, height } = PEBBLE;
  const alpha = (fill.length === 9 ? Number.parseInt(fill.slice(7, 9), 16) : 255) / (behind ? 2 : 1);
  const body = `<rect width="${width}" height="${height}" rx="${height / 2}" fill="${fill.slice(0, 7)}" fill-opacity="${num(alpha / 255)}"/>`;
  const ring = `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="${(height - 1) / 2}" fill="none" ${paint(edge, "stroke")} stroke-width="1"/>`;
  return svg(width, height, `${body}${ring}`);
}

/**
 * The pebble in two pictures, so it spans however many buttons a window has
 * (a dialog may have close alone): its body, a long pill whose right end is
 * cut off where the buttons end, and its right end, the cap, half its height
 * wide, drawn after them. Each is the fill (half there behind a window not in
 * front, as paint.rs's palette halves it) and the edge, a hairline inside it
 * (comp's `rounded_ring`); where they meet, both are the straight band.
 */
export function pebbleParts(fill: string, edge: string, behind: boolean): { body: string; cap: string } {
  const { height } = PEBBLE;
  const round = height / 2;
  const alpha = (fill.length === 9 ? Number.parseInt(fill.slice(7, 9), 16) : 255) / (behind ? 2 : 1);
  const pill = (x: number, width: number): string =>
    `<rect x="${x}" width="${width}" height="${height}" rx="${round}" fill="${fill.slice(0, 7)}" fill-opacity="${num(alpha / 255)}"/>` +
    `<rect x="${x + 0.5}" y="0.5" width="${width - 1}" height="${height - 1}" rx="${round - 0.5}" fill="none" ${paint(edge, "stroke")} stroke-width="1"/>`;
  return { body: svg(PEBBLE.body, height, pill(0, PEBBLE.body)), cap: svg(round, height, pill(-round, height)) };
}
