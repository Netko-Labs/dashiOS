/**
 * The glyph alone, for the taskbar (design.html IC-5, AN-5; the Mochi set's `desk/src/lit.js` `litBare`): no tile, the
 * bar is the tile. Its soft part at 45 %, its contact shadow, and running, Hotaru's light laid straight on the bar's
 * milk, broader and lower than in a tile (σ 110, gain 1.3) at 0.85 (Dark 0.8). The glyph fills 0.6 of the 1024 canvas,
 * so a box of `size` points draws the canvas at size / 0.6; the canvas reaches past the square for the light.
 */

import type { Dashicon } from "../types.ts";
import { BARE, RUNNING } from "./hotaru.ts";
import { glyphParts } from "./tile.ts";
import type { IconMode } from "./tones.ts";

/** How much of the 1024 canvas a bare glyph's box is. */
export const BARE_SHARE = 0.6;
/** How far the bare picture reaches past the 1024 square on each side, for its light. */
export const BARE_MARGIN = 256;

/** The bare glyph as one SVG, `size` px wide (its whole canvas). */
export function bareSvg(icon: Dashicon, mode: IconMode, lit: boolean, size: number): string {
  const uid = `${icon.key}-${mode}-bare-${lit ? "on" : "off"}`;
  const parts = glyphParts(icon, mode, lit ? RUNNING : 0, uid, { sigma: BARE.sigma, gain: BARE.gain });
  const box = 1024 + 2 * BARE_MARGIN;
  const light = parts.light ? `<g opacity="${BARE.opacity[mode]}">${parts.light}</g>` : "";
  const soft = parts.inside ? `<g opacity="${BARE.soft}">${parts.inside}</g>` : "";
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-BARE_MARGIN} ${-BARE_MARGIN} ${box} ${box}" width="${size}" height="${size}">` +
    `<defs>${parts.defs}</defs>${light}${soft}${parts.face}</svg>`
  );
}
