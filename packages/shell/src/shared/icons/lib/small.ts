/**
 * The 32 and 16 px drawings (design.html IC-6; the Mochi set's `desk/src/small-lit.js`, way d): drawn on their own
 * grids from each file's `sizes`, never shrunk. The tile there is always its solid twin (32: a = 14, 16: a = 7), with
 * a 1 px rim of light and a 1 px hairline (22 %, Dark 60 %); the soft parts survive only at 32. Running, the 32 has
 * the same reflection on its grid (σ 140 of 1024, about 4.4 px); the 16 has none.
 */

import { TILE_GLASS } from "@dashi/ui";
import type { Dashicon } from "../types.ts";
import { type Grid, layersSvg } from "./draw.ts";
import { isClosed, REFLECTION } from "./hotaru.ts";
import { squircle } from "./shapes.ts";
import { gradient } from "./tile.ts";
import { type GlyphTones, glyphTones, type IconMode, lightTone, sparkTones } from "./tones.ts";

const f = (value: number): number => +value.toFixed(3);

/** The light round a small glyph: its alpha blurred, outside its silhouette closed by `close`, in `colour`. */
const halo = (id: string, colour: string, alpha: number, sigma: number, close: number, gain: number): string =>
  `<filter id="${id}" x="-40%" y="-40%" width="180%" height="180%" color-interpolation-filters="sRGB">` +
  `<feMorphology in="SourceAlpha" operator="dilate" radius="${close}" result="d"/><feMorphology in="d" operator="erode" radius="${close}" result="cl"/>` +
  `<feGaussianBlur in="SourceAlpha" stdDeviation="${f(sigma)}" result="b0"/><feComponentTransfer in="b0" result="b"><feFuncA type="linear" slope="${gain}"/></feComponentTransfer>` +
  `<feComposite in="b" in2="cl" operator="out" result="ring"/><feFlood flood-color="${colour}" flood-opacity="${f(alpha)}"/><feComposite in2="ring" operator="in"/></filter>`;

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

/** One icon at 32 or 16 px, `px` wide, lit at `level` (only the 32 shows it). */
export function smallSvg(icon: Dashicon, grid: Exclude<Grid, 1024>, mode: IconMode, level: number, px: number): string {
  const a = grid === 32 ? 14 : 7;
  const tile = squircle(grid / 2, grid / 2, a, 360);
  const uid = `${icon.key}-${grid}-${mode}-${level > 0 ? "on" : "off"}`;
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
  let defs = "";
  let lamp = "";
  if (grid === 32 && level > 0) {
    const p = REFLECTION[mode];
    const tone = lightTone(icon.tile, icon.spark, mode);
    defs += halo(I("g"), tone.colour, Math.min(1, p.alpha * level), (p.sigma * 32) / 1024, isClosed(icon.key) ? 0 : 2, p.gain);
    lamp = `<g filter="url(#${I("g")})">${drawn.face}</g>`;
  }
  const shadow =
    grid === 32
      ? `<filter id="${I("ts")}" x="-10%" y="-10%" width="120%" height="130%"><feGaussianBlur in="SourceAlpha" stdDeviation=".45"/><feOffset dy=".6" result="o"/><feFlood flood-color="black" flood-opacity="${light ? 0.16 : 0.5}"/><feComposite in2="o" operator="in" result="s"/><feMerge><feMergeNode in="s"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`
      : "";
  const paints = smallPaints(I, grid, mode, glyph, spark);
  const soft = drawn.inside ? `<g filter="url(#${I("soft")})">${drawn.inside}</g>` : "";
  const body =
    `<path d="${tile}" fill="${M.solid}"${grid === 32 ? ` filter="url(#${I("ts")})"` : ""}/>` +
    `<g clip-path="url(#${I("tile")})"><rect width="${grid}" height="${grid}" fill="${M.deep.colour}" fill-opacity="${M.deep.alpha}"/>${lamp}${soft}` +
    `<rect width="${grid}" height="${grid}" fill="url(#${I("veil")})"/><path d="${tile}" fill="none" stroke="url(#${I("rim")})" stroke-width="2"/>` +
    `<path d="${tile}" fill="none" stroke="${M.edge.colour}" stroke-opacity="${light ? 0.22 : 0.6}" stroke-width="1"/></g>${drawn.face}`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${grid} ${grid}" width="${f(px)}" height="${f(px)}"><defs>${paints}${shadow}` +
    `<clipPath id="${I("tile")}"><path d="${tile}"/></clipPath><filter id="${I("soft")}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation=".5"/></filter>${defs}</defs>${body}</svg>`
  );
}
