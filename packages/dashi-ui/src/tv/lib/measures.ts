/**
 * The TV's login screen in points (docs/tv/design.md, "Signing in"): 960 × 540 whatever the screen, read from three
 * metres. Words are TYPE's roles at the text size in use; these are the rest.
 */

import { RADIUS, SPACE } from "../../theme/index.ts";

export const TV = {
  /** A TV may crop 5 % at each edge: nothing but the picture goes there. */
  safe: { x: 48, y: 27 },
  /** The ring, wider than the desktop's 2: it is the only pointer. */
  ring: 3,
  /** At rest: how tall the clock's figures stand. */
  clock: 112,
  face: { size: 112, pitch: 152, shown: 5, more: 28 },
  tile: { width: 164, height: 60, gap: SPACE.inset, shown: 5, glances: 4, disc: 36, glyph: 20, radius: RADIUS.inkCard },
  system: { height: 36, gap: SPACE.inset, glyph: 16 },
  signing: { face: 96, width: 300, field: 44, dot: 9 },
  key: { width: 40, height: 44, gap: SPACE.s },
} as const;

/** At rest the words move a little every minute, so a screen left on doesn't keep their shape. */
const DRIFT: readonly { x: number; y: number }[] = [
  { x: 0, y: 0 },
  { x: 4, y: -2 },
  { x: 8, y: -4 },
  { x: 6, y: -8 },
  { x: 2, y: -6 },
  { x: 10, y: -2 },
];
export const driftAt = (minute: number): { x: number; y: number } => DRIFT[minute % DRIFT.length] ?? { x: 0, y: 0 };

/** The middles of `count` things `pitch` apart, centred: points right of the screen's middle. */
export const centresOf = (count: number, pitch: number): number[] => Array.from({ length: count }, (_, index) => (index - (count - 1) / 2) * pitch);

/** The first of the `shown` in a row of `count`, the ring's one kept in the middle when it can be. */
export const windowStart = (count: number, at: number, shown: number): number => Math.max(0, Math.min(at - Math.floor(shown / 2), count - shown));
