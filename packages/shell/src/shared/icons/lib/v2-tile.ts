/**
 * An icons v2 picture (design.html IC2-1, IC2-5, IC2-6): the squircle filled by the tile's paint and the object over
 * it, cut to the squircle. Nothing outside it (no shadow, no glow: the Dock's glass and the shell give depth); the
 * canvas keeps Nyūhaku's margin, so every icon lays over a tile's box alike. The 32 and 16 drawings are the file's own,
 * on their grids; the taskbar's bare picture is the whole tile, as large as a bare glyph's box. By night the tile wears
 * its edge (IC2-8, `ICON_EDGE`): one even line just inside the squircle, cut to it, drawn over the object, `edge` grid
 * units wide (one device pixel where it is shown: pictures.ts works it out).
 */

import { ICON_EDGE } from "@dashios/ui";

import type { V2Icon } from "../types.ts";
import { BARE_MARGIN, BARE_SHARE } from "./bare.ts";
import type { Grid } from "./draw.ts";
import { squircle } from "./shapes.ts";
import { MARGIN, TILE_PATH } from "./tile.ts";
import type { IconMode } from "./tones.ts";
import { paintAttrs, tilePaint, type V2Context, v2ItemsSvg } from "./v2-draw.ts";

const f = (value: number): number => +value.toFixed(3);

/** The edge by night, `edge` grid units inside `outline`: a stroke twice as wide on it, its outer half cut by the clip. */
function edgeSvg(outline: string, mode: IconMode, edge: number): string {
  if (mode !== "dark" || edge <= 0) return "";
  const { colour, alpha } = ICON_EDGE.dark;
  return `<path d="${outline}" fill="none" stroke="${colour}" stroke-opacity="${alpha}" stroke-width="${f(2 * edge)}"/>`;
}

/** The tile and its object on one grid, cut to `outline` (with its edge by night, `edge` units wide): `{ defs, body }`. */
function drawn(icon: V2Icon, grid: Grid, mode: IconMode, uid: string, outline: string, day: number, edge: number): { defs: string; body: string } {
  const ctx: V2Context = { mode, uid, defs: [], day };
  const ground = paintAttrs("fill", tilePaint(icon.tile, icon.colour), ctx) ?? 'fill="black"';
  const items = grid === 1024 ? icon.shapes : icon.sizes[grid === 32 ? "32" : "16"].shapes;
  const object = v2ItemsSvg(items, grid, ctx);
  const clip = `<clipPath id="${uid}-tc"><path d="${outline}"/></clipPath>`;
  return {
    defs: `${clip}${ctx.defs.join("")}`,
    body: `<g clip-path="url(#${uid}-tc)"><rect width="${grid}" height="${grid}" ${ground}/>${object}${edgeSvg(outline, mode, edge)}</g>`,
  };
}

/** Today's day of the month. */
export const today = (): number => new Date().getDate();

/** The tile on its 1024 canvas, `size` px wide (its canvas, `margin` round the square, kept empty). */
export function v2TileSvg(icon: V2Icon, mode: IconMode, size: number, margin = MARGIN, day = today(), edge = 0): string {
  const uid = `${icon.key}-${mode}-v2`;
  const { defs, body } = drawn(icon, 1024, mode, uid, TILE_PATH, day, edge);
  const box = 1024 + 2 * margin;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-margin} ${-margin} ${box} ${box}" width="${f(size)}" height="${f(size)}"><defs>${defs}</defs>${body}</svg>`;
}

/** One icon at 32 or 16 px, `px` wide: its own drawing, the squircle a = 14 or 7. */
export function v2SmallSvg(icon: V2Icon, grid: 32 | 16, mode: IconMode, px: number, day = today(), edge = 0): string {
  const uid = `${icon.key}-${grid}-${mode}-v2`;
  const { defs, body } = drawn(icon, grid, mode, uid, squircle(grid / 2, grid / 2, grid === 32 ? 14 : 7, 360), day, edge);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${grid} ${grid}" width="${f(px)}" height="${f(px)}"><defs>${defs}</defs>${body}</svg>`;
}

/** The taskbar's picture: the whole tile as large as a bare glyph's box (a v2 object is the tile). */
export function v2BareSvg(icon: V2Icon, mode: IconMode, size: number, day = today(), edge = 0): string {
  const uid = `${icon.key}-${mode}-v2bare`;
  const { defs, body } = drawn(icon, 1024, mode, uid, TILE_PATH, day, edge);
  const box = 1024 + 2 * BARE_MARGIN;
  const scale = f((1024 * BARE_SHARE) / 896);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-BARE_MARGIN} ${-BARE_MARGIN} ${box} ${box}" width="${f(size)}" height="${f(size)}">` +
    `<defs>${defs}</defs><g transform="translate(512 512) scale(${scale}) translate(-512 -512)">${body}</g></svg>`
  );
}
