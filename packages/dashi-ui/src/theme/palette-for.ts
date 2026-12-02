/**
 * The palette to paint with: Light or Dark, with the person's accent (one of Ristretto's ten, CO-10) drawn into
 * the keys it owns (accent/: the fills and their steps, the washes, the accent's ink). Mauve, or no accent, is
 * palette.ts's sets themselves.
 */

import { type AccentName, accentTokens, DEFAULT_ACCENT } from "./accent/index.ts";
import { darkColors, lightColors, type Palette } from "./palette.ts";

const painted = new Map<string, Palette>();

/** The palette for the Dark Mode switch and the accent (null or mauve: the sets themselves). */
export function paletteFor(dark: boolean, accent: AccentName | null = null): Palette {
  const base = dark ? darkColors : lightColors;
  if (accent === null || accent === DEFAULT_ACCENT) return base;
  const key = `${accent}|${dark}`;
  let palette = painted.get(key);
  if (!palette) {
    palette = { ...base, ...accentTokens(accent, dark) };
    painted.set(key, palette);
  }
  return palette;
}
