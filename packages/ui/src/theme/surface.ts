/**
 * The grounds Dashi's windows paint on: System Settings and the first-party
 * apps. A window is opaque (it has nothing to see through), so these are solid
 * colours from Ristretto's neutrals (CO-1): the window, a card's white, and
 * the text washed over them where a step between is needed; the sidebar
 * without focus is the thick glass's solid twin (GL-2). The shell's own glass
 * (menus, the Dock) paints from the palette directly.
 */

import { useContext } from "react";
import { useDark } from "./appearance.ts";
import { GLASS } from "./glass.ts";
import { over } from "./lib/oklch.ts";
import { glassSurface, OnGlassContext } from "./on-glass.ts";
import { TRUE_BLACK } from "./palette.ts";
import { RISTRETTO_NEUTRALS } from "./ristretto.ts";

export interface Surface {
  window: string;
  sidebar: string;
  /** A grouped card of rows. */
  card: string;
  /** A text field, or a list sunk into a card. */
  field: string;
  /** Every other row of a table (macOS's alternating rows). */
  stripe: string;
  /** Behind media: a picture or a document's pages in a viewer (Preview), a shade off the window so pages stand out. */
  canvas: string;
}

const DAY = RISTRETTO_NEUTRALS.light;

/** By day: the window's cool grey, white cards, a field the window's grey sunk in its card, a stripe and the canvas the text washed in. */
export const LIGHT_SURFACE: Surface = {
  window: DAY.window,
  sidebar: GLASS.levels.thick.light.solid,
  card: DAY.card,
  field: DAY.window,
  stripe: over(DAY.text, 0.03, DAY.card),
  canvas: over(DAY.text, 0.06, DAY.window),
};
/**
 * True black: the window is #000000, a field and a stripe are Ristretto's
 * card (#0E0E13), a card its raised step (#16161C), so a field in a card is
 * sunk below it; the sidebar is the thick glass's solid twin. Media sits on
 * the black itself: there is nothing darker for `canvas` to be.
 */
export const DARK_SURFACE: Surface = {
  window: TRUE_BLACK.ground,
  sidebar: GLASS.levels.thick.dark.solid,
  card: TRUE_BLACK.raised,
  field: TRUE_BLACK.lift,
  stripe: TRUE_BLACK.lift,
  canvas: TRUE_BLACK.ground,
};

/** The grounds right now; on glass a field, a card and a stripe are fills laid on it. */
export function useSurface(): Surface {
  const dark = useDark();
  const base = dark ? DARK_SURFACE : LIGHT_SURFACE;
  return useContext(OnGlassContext) ? glassSurface(base, dark) : base;
}
