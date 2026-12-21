/**
 * The 32 and 16 px drawings (design.html IC-6; the Mochi set's small drawings): drawn on their own grids from each
 * file's `sizes`, never shrunk. The tile there is always its solid twin (32: a = 14, 16: a = 7), with a 1 px rim of
 * light and a 1 px hairline (22 %, Dark 60 %); the soft parts survive only at 32.
 */

import { TILE_GLASS } from "@dashios/ui";
import type { NyuhakuIcon } from "../types.ts";
import { type Grid, layersSvg } from "./draw.ts";
import { squircle } from "./shapes.ts";
import { gradient } from "./tile.ts";
import { type GlyphTones, glyphTones, type IconMode, sparkTones } from "./tones.ts";

const f = (value: number): number => +value.toFixed(3);

/** The small drawing's gradients: the glyph's (over its middle), the spark's, the veil's and the rim's. */
function smallPaints(I: (name: string) => string, grid: number, mode: IconMode, glyph: GlyphTones, spark: GlyphTones | null): string {
  const M = TILE_GLASS[mode];
  const m = grid === 32 ? 2 : 1;
  const face = gradient(
    I("f"),
    [
      [0, glyph.top],
      [1, glyph.bottom],
    ],
    m + grid * 0.2,
    grid - m - grid * 0.2,
  );
  const sparkPaint = spark
    ? gradient(
        I("sp"),
        [
          [0, spark.top],
          [1, spark.bottom],
        ],
        0,
        grid,
      )
    : "";
  const veil = gradient(
    I("veil"),
    [
      [0, M.veil.top.colour, M.veil.top.alpha],
      [1, M.veil.foot.colour, M.veil.foot.alpha],
    ],
    m,
    grid - m,
  );
  const rim = gradient(
    I("rim"),
    [
      [0, "white", M.rim[0]],
      [0.5, "white", M.rim[1] * 0.6],
      [1, "white", 0],
    ],
    m,
    grid - m,
  );
  return face + sparkPaint + veil + rim;
}

/** One icon at 32 or 16 px, `px` wide. */
export function smallSvg(icon: NyuhakuIcon, grid: Exclude<Grid, 1024>, mode: IconMode, px: number): string {
  const a = grid === 32 ? 14 : 7;
  const tile = squircle(grid / 2, grid / 2, a, 360);
  const uid = `${icon.key}-${grid}-${mode}`;
  const I = (name: string): string => `${uid}-${name}`;
  const M = TILE_GLASS[mode];
  const light = mode === "light";
  const glyph = glyphTones(icon.tile, mode);
  const spark = icon.spark ? sparkTones(icon.spark, icon.tile, mode) : null;
  const cut = (name: string, inner: string, holes: string): string =>
    `<mask id="${I(name)}" maskUnits="userSpaceOnUse" x="0" y="0" width="${grid}" height="${grid}"><rect width="${grid}" height="${grid}" fill="white"/>${holes}</mask><g mask="url(#${I(name)})">${inner}</g>`;
  const drawn = layersSvg(icon.sizes[grid === 32 ? "32" : "16"].layers, grid, {
    face: `url(#${I("f")})`,
    spark: spark ? `url(#${I("sp")})` : "",
    soft: glyph.soft,
    cut,
  });
  const shadow =
    grid === 32
      ? `<filter id="${I("ts")}" x="-10%" y="-10%" width="120%" height="130%"><feGaussianBlur in="SourceAlpha" stdDeviation=".45"/><feOffset dy=".6" result="o"/><feFlood flood-color="black" flood-opacity="${light ? 0.16 : 0.5}"/><feComposite in2="o" operator="in" result="s"/><feMerge><feMergeNode in="s"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`
      : "";
  const paints = smallPaints(I, grid, mode, glyph, spark);
  const soft = drawn.inside ? `<g filter="url(#${I("soft")})">${drawn.inside}</g>` : "";
  const body =
    `<path d="${tile}" fill="${M.solid}"${grid === 32 ? ` filter="url(#${I("ts")})"` : ""}/>` +
    `<g clip-path="url(#${I("tile")})"><rect width="${grid}" height="${grid}" fill="${M.deep.colour}" fill-opacity="${M.deep.alpha}"/>${soft}` +
    `<rect width="${grid}" height="${grid}" fill="url(#${I("veil")})"/><path d="${tile}" fill="none" stroke="url(#${I("rim")})" stroke-width="2"/>` +
    `<path d="${tile}" fill="none" stroke="${M.edge.colour}" stroke-opacity="${light ? 0.22 : 0.6}" stroke-width="1"/></g>${drawn.face}`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${grid} ${grid}" width="${f(px)}" height="${f(px)}"><defs>${paints}${shadow}` +
    `<clipPath id="${I("tile")}"><path d="${tile}"/></clipPath><filter id="${I("soft")}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation=".5"/></filter></defs>${body}</svg>`
  );
}
