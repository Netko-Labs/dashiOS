/**
 * The tile on its 1024 canvas (design.html IC-1, IC-5; the Mochi set's `desk/src/lit.js` `litTileSVG` and
 * `nyuhaku/engine.js`), back to front: its shadow, outside it only · the solid ground and the deep milk (the solid
 * twin), or only the deep milk graded to sit on the Dock's own glass (the Dock twin, NY-4) · Hotaru's reflection
 * while the app runs · the soft part, blurred · the veil · the inner shade, the lit rim and the hairline · the glyph,
 * set 12 % larger, its contact shadow under it. The canvas reaches past the 1024 square so the shadow is never cut.
 */

import { GLASS, TILE_GLASS } from "@dashi/ui";
import type { Dashicon } from "../types.ts";
import { layersSvg } from "./draw.ts";
import { closeOf, contactFilter, haloFilter, REFLECTION } from "./hotaru.ts";
import { squircle } from "./shapes.ts";
import { spanOf } from "./span.ts";
import { glyphTones, type IconMode, lightTone, sparkTones } from "./tones.ts";

/** The squircle on the 1024 canvas: a = 448 (IC-1). */
export const TILE_PATH = squircle(512, 512, 448);
/** Every glyph is drawn on its keylines, then set this much larger: on milk the glyph alone carries the colour. */
export const GLYPH_SCALE = 1.12;
/** How far the picture reaches past the 1024 square on each side, for the tile's shadow. */
export const MARGIN = 128;

export const grow = (body: string): string => (body ? `<g transform="translate(512 512) scale(${GLYPH_SCALE}) translate(-512 -512)">${body}</g>` : "");

const f = (value: number): number => +value.toFixed(3);

/** A vertical gradient in user space: [offset, colour, alpha] stops from y0 to y1. */
export const gradient = (id: string, stops: readonly (readonly [number, string, number?])[], y0 = 64, y1 = 960): string =>
  `<linearGradient id="${id}" x1="0" y1="${f(y0)}" x2="0" y2="${f(y1)}" gradientUnits="userSpaceOnUse">${stops
    .map(([offset, colour, alpha = 1]) => `<stop offset="${offset}" stop-color="${colour}" stop-opacity="${f(alpha)}"/>`)
    .join("")}</linearGradient>`;

/** Where a tile is drawn: opaque over its own ground, or over the Dock's glass. */
export type TileHost = "solid" | "dock";

/** A glyph ready to lay on glass: its defs, its soft part (behind the frost), its light (behind the veil) and its face. */
export interface GlyphParts {
  defs: string;
  inside: string;
  light: string;
  face: string;
}

/** The glyph's paints, layers and lights for one tile; `level` is the reflection's share (0 off, RUNNING on). */
export function glyphParts(icon: Dashicon, mode: IconMode, level: number, uid: string, sigma?: { sigma: number; gain: number }): GlyphParts {
  const I = (name: string): string => `${uid}-${name}`;
  const glyph = glyphTones(icon.tile, mode);
  const spark = icon.spark ? sparkTones(icon.spark, icon.tile, mode) : null;
  const cut = (name: string, inner: string, holes: string): string =>
    `<mask id="${I(name)}" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><rect width="1024" height="1024" fill="white"/>${holes}</mask><g mask="url(#${I(name)})">${inner}</g>`;
  const drawn = layersSvg(icon.layers, 1024, { face: `url(#${I("face")})`, spark: spark ? `url(#${I("spark")})` : "", soft: glyph.soft, cut });
  const [top, foot] = spanOf(icon.layers);
  const span: [number, number] = [512 + (top - 512) * GLYPH_SCALE, 512 + (foot - 512) * GLYPH_SCALE];
  const M = TILE_GLASS[mode];
  let defs =
    gradient(
      I("face"),
      [
        [0, glyph.top],
        [0.5, glyph.mid],
        [1, glyph.bottom],
      ],
      ...span,
    ) +
    (spark
      ? gradient(
          I("spark"),
          [
            [0, spark.top],
            [1, spark.bottom],
          ],
          ...span,
        )
      : "") +
    `<filter id="${I("soft")}" x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${TILE_GLASS.softBlur}"/></filter>` +
    contactFilter(I("contact"), icon.key, mode, mode === "light" ? glyph.shade : "black", M.contact);
  let light = "";
  if (level > 0) {
    const p = REFLECTION[mode];
    const tone = lightTone(icon.tile, icon.spark, mode);
    const alpha = Math.min(1, p.alpha * level * (tone.neutral && mode === "dark" ? 0.7 : 1));
    defs += haloFilter(I("glow"), tone.colour, alpha, sigma?.sigma ?? p.sigma, closeOf(icon.key, p.close), sigma?.gain ?? p.gain, p.keepOff);
    light = `<g filter="url(#${I("glow")})">${grow(drawn.face)}</g>`;
  }
  const face = drawn.face ? `<g filter="url(#${I("contact")})">${grow(drawn.face)}</g>` : "";
  return { defs, inside: grow(drawn.inside), light, face };
}

/** The tile's shadow, key then ambient, outside it only. */
function shadow(I: (name: string) => string, mode: IconMode): string {
  const sh = TILE_GLASS[mode].shadow;
  const blurs = sh.map(
    ([sigma], i) => `<filter id="${I(`sh${i}`)}" x="-30%" y="-30%" width="160%" height="170%"><feGaussianBlur stdDeviation="${sigma}"/></filter>`,
  );
  const mask = `<mask id="${I("out")}" maskUnits="userSpaceOnUse" x="-200" y="-200" width="1424" height="1424"><rect x="-200" y="-200" width="1424" height="1424" fill="white"/><path d="${TILE_PATH}" fill="black"/></mask>`;
  const layers = sh.map(
    ([, dy, alpha], i) => `<path d="${TILE_PATH}" fill="black" opacity="${alpha}" transform="translate(0 ${dy})" filter="url(#${I(`sh${i}`)})"/>`,
  );
  return `<defs>${blurs.join("")}${mask}</defs><g mask="url(#${I("out")})">${layers.join("")}</g>`;
}

/** The glass over its milk: the inner shade (most at the foot), the lit rim, the hairline. */
function glassEdge(I: (name: string) => string, mode: IconMode): string {
  const M = TILE_GLASS[mode];
  const rim = `<linearGradient id="${I("rim")}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="white" stop-opacity="${M.rim[0]}"/><stop offset="0.45" stop-color="white" stop-opacity="${M.rim[1]}"/><stop offset="1" stop-color="white" stop-opacity="${M.rim[2]}"/></linearGradient>`;
  const fade = `<linearGradient id="${I("shw")}" x1="0" y1="64" x2="0" y2="960" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="white" stop-opacity=".35"/><stop offset=".6" stop-color="white" stop-opacity=".6"/><stop offset="1" stop-color="white"/></linearGradient>`;
  const mask = `<mask id="${I("shm")}" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><rect width="1024" height="1024" fill="url(#${I("shw")})"/></mask>`;
  const blur = `<filter id="${I("shb")}" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="26"/></filter>`;
  return (
    `<defs>${rim}${fade}${mask}${blur}</defs>` +
    `<g mask="url(#${I("shm")})"><path d="${TILE_PATH}" fill="none" stroke="black" stroke-opacity="${M.shade}" stroke-width="84" filter="url(#${I("shb")})"/></g>` +
    `<path d="${TILE_PATH}" fill="none" stroke="url(#${I("rim")})" stroke-width="24"/><path d="${TILE_PATH}" fill="none" stroke="${M.edge.colour}" stroke-opacity="${M.edge.alpha}" stroke-width="5"/>`
  );
}

/** The deep milk's α at the top and the foot in the Dock, so the Dock's glass and the tile's milk together are the tile's. */
export function dockLayers(mode: IconMode): { top: number; bottom: number } {
  const M = TILE_GLASS[mode];
  const dock = GLASS.levels.thin[mode].least;
  const total = (deep: number, veil: number): number => 1 - (1 - deep) * (1 - veil);
  const deepFor = (veil: number): number => Math.max(0, 1 - (1 - (1 - (1 - total(M.deep.alpha, veil)) / (1 - dock))) / (1 - veil));
  return { top: deepFor(M.veil.top.alpha), bottom: deepFor(M.veil.foot.alpha) };
}

/** The glass under the glyph: the ground and deep milk (or the Dock's graded milk), the light, the soft part, the veil, the edge. */
function glass(I: (name: string) => string, mode: IconMode, host: TileHost, parts: { inside: string; light: string }): string {
  const M = TILE_GLASS[mode];
  const ground =
    host === "solid"
      ? `<rect width="1024" height="1024" fill="${M.solid}"/><rect width="1024" height="1024" fill="${M.deep.colour}" fill-opacity="${M.deep.alpha}"/>`
      : `<rect width="1024" height="1024" fill="url(#${I("deep")})"/>`;
  const soft = parts.inside ? `<g filter="url(#${I("soft")})">${parts.inside}</g>` : "";
  return `<g clip-path="url(#${I("tc")})">${ground}${parts.light}${soft}<rect width="1024" height="1024" fill="url(#${I("veil")})"/>${glassEdge(I, mode)}</g>`;
}

/**
 * The whole tile as one SVG, `size` px wide (its canvas, `margin` round the 1024 square for the shadow: the icon theme's
 * pictures keep to the square, as other apps' icons do).
 */
export function tileSvg(icon: Dashicon, mode: IconMode, level: number, host: TileHost, size: number, margin = MARGIN): string {
  const uid = `${icon.key}-${mode}-${host}-${level > 0 ? "on" : "off"}`;
  return tileWith(uid, mode, host, size, margin, glyphParts(icon, mode, level, uid));
}

/** The tile with what lies on it: a Dashi glyph's parts, or another maker's logo (others.ts) as its face. */
export function tileWith(uid: string, mode: IconMode, host: TileHost, size: number, margin: number, parts: GlyphParts): string {
  const I = (name: string): string => `${uid}-${name}`;
  const M = TILE_GLASS[mode];
  const dock = host === "dock" ? dockLayers(mode) : null;
  const deep = dock
    ? gradient(I("deep"), [
        [0, M.deep.colour, dock.top],
        [1, M.deep.colour, dock.bottom],
      ])
    : "";
  const veil = gradient(I("veil"), [
    [0, M.veil.top.colour, M.veil.top.alpha],
    [1, M.veil.foot.colour, M.veil.foot.alpha],
  ]);
  const box = 1024 + 2 * margin;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-margin} ${-margin} ${box} ${box}" width="${size}" height="${size}">` +
    `<defs>${parts.defs}${deep}${veil}<clipPath id="${I("tc")}"><path d="${TILE_PATH}"/></clipPath></defs>` +
    `${shadow(I, mode)}${glass(I, mode, host, parts)}${parts.face}</svg>`
  );
}

/** Another maker's picture as it is, cut to the squircle (IC-8, as-is): its shadow, the picture, the hairline. */
export function cutSvg(uid: string, mode: IconMode, size: number, picture: string): string {
  const I = (name: string): string => `${uid}-${name}`;
  const M = TILE_GLASS[mode];
  const box = 1024 + 2 * MARGIN;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-MARGIN} ${-MARGIN} ${box} ${box}" width="${size}" height="${size}">` +
    `<defs><clipPath id="${I("tc")}"><path d="${TILE_PATH}"/></clipPath></defs>${shadow(I, mode)}` +
    `<g clip-path="url(#${I("tc")})">${picture}</g><path d="${TILE_PATH}" fill="none" stroke="${M.edge.colour}" stroke-opacity="${M.edge.alpha}" stroke-width="5"/></svg>`
  );
}
