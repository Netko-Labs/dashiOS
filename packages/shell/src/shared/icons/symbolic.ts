/**
 * An app's symbolic glyph where the system shows it in colour (design.html IC-7, CO-17; decisions.md D1006): the
 * `.dashicon`'s symbolic.svg (Dashi's 16 grid, `currentColor`) and the colour its tile names, for Dashi's own icons
 * named by their path (`dashiconPath`) or their installed name (`dev.dashi.files`). Another maker's picture has none:
 * it shows as it is.
 */

import type { RistrettoName } from "@dashios/ui";
import { dashiconKey } from "./files.ts";
import { dashicon, keyOfThemeName } from "./set.ts";

export interface Symbolic {
  /** The symbolic glyph's SVG, drawn in `currentColor`. */
  svg: string;
  /** The colour its tile names (IC-4), or a v2 icon's own colour (IC2-2). */
  colour: RistrettoName;
}

/** The symbolic glyph of Dashi's icon behind `source` (a path or an installed name), or null for any other picture. */
export function symbolicOf(source: string): Symbolic | null {
  const key = dashiconKey(source) ?? keyOfThemeName(source);
  const icon = key ? dashicon(key) : null;
  return icon ? { svg: icon.symbolicSvg, colour: icon.system === "v2" ? icon.colour : icon.tile } : null;
}
