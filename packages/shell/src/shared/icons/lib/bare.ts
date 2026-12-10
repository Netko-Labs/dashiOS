/**
 * The glyph alone, for the taskbar (design.html IC-1, AN-5): no tile, the bar is the tile. Its soft part at 45 % and
 * its contact shadow. The glyph fills 0.6 of the 1024 canvas, so a box of `size` points draws the canvas at
 * size / 0.6; the canvas reaches a little past the square for the contact shadow.
 */

import type { NyuhakuIcon } from "../types.ts";
import { glyphParts } from "./tile.ts";
import type { IconMode } from "./tones.ts";

/** How much of the 1024 canvas a bare glyph's box is. */
export const BARE_SHARE = 0.6;
/** How far the bare picture reaches past the 1024 square on each side, for the contact shadow (σ 6, 6 down). */
export const BARE_MARGIN = 32;
/** The soft part's share on the bar's milk. */
const SOFT = 0.45;

/** The bare glyph as one SVG, `size` px wide (its whole canvas). */
export function bareSvg(icon: NyuhakuIcon, mode: IconMode, size: number): string {
  const uid = `${icon.key}-${mode}-bare`;
  const parts = glyphParts(icon, mode, uid);
  const box = 1024 + 2 * BARE_MARGIN;
  const soft = parts.inside ? `<g opacity="${SOFT}">${parts.inside}</g>` : "";
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-BARE_MARGIN} ${-BARE_MARGIN} ${box} ${box}" width="${size}" height="${size}">` +
    `<defs>${parts.defs}</defs>${soft}${parts.face}</svg>`
  );
}
