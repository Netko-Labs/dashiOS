/**
 * The colour behind a person's initials (docs/design.html LK-13; decisions.md D1832): one of seven of Ristretto's hues,
 * each at the same lightness and chroma, muted so a row of faces stays quieter than the wallpaper and the field's ring.
 * White words hold 6:1 on every one.
 */

import { hexToOklch, oklchToHex } from "./lib/oklch.ts";
import { RISTRETTO, type RistrettoName } from "./ristretto.ts";

/** Neighbours in the list are far apart in hue, so two people side by side never look alike. */
export const FACE_COLOURS = ["mauve", "sapphire", "maroon", "green", "blue", "peach", "teal"] as const satisfies readonly RistrettoName[];
export const FACE_TONE = { L: 0.48, C: 0.1 } as const;

const GROUNDS = FACE_COLOURS.map((name) => oklchToHex({ ...FACE_TONE, H: hexToOklch(RISTRETTO[name].deep.words).H }));

/** The ground of the `index`th person's face; the seven come round again. */
export function faceGround(index: number): string {
  const at = ((index % GROUNDS.length) + GROUNDS.length) % GROUNDS.length;
  return GROUNDS[at] ?? RISTRETTO.overlay.deep.words;
}
