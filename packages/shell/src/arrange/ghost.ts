/**
 * The snap ghost's colours (M1, decisions.md D1194): where a dragged window would tile, the compositor draws the
 * window's own picture under a wash of the person's accent, ringed in its ink (render/scene/ghost.rs). The mode
 * and the accent are the shell's to say; the arranger sends them with the zones (lib/drags.ts).
 */

import { type AccentName, paletteFor } from "@dashi/ui";

/** The ghost's veil and rim. */
export interface GhostColours {
  veil: string;
  rim: string;
}

/**
 * The ghost's colours in a mode, from the person's accent: a wash of its fill (the lit row's: its Light tone by day,
 * its deep tone by night) at 22 % by day and 40 % by night, so the window's picture shows through; the rim the
 * accent's ink (its Dark tone by night).
 */
export function ghostColours(dark: boolean, accent: AccentName | null = null): GhostColours {
  const palette = paletteFor(dark, accent);
  return { veil: `${palette.selection.slice(0, 7)}${dark ? VEIL.night : VEIL.day}`, rim: palette.accentInk };
}

/** How opaque the veil is (hex alpha): 22 % by day, 40 % by night. */
const VEIL = { day: "38", night: "66" } as const;
