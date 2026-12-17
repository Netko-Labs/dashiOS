/**
 * The login screen on a TV (docs/tv/design.md, "Signing in"; decisions.md D1700): read from across a room and worked
 * with a remote. `DASHI_GREETER_TV=1` (the TV package's greetd command) turns it on: every screen is laid out 540
 * points tall, the words start at Large, and the keys are on the screen.
 */

/** The TV layout's height in points: scale 2 at 1080p, 4 at 4K. */
const ROWS = 540;
/** Scales the compositor takes (its `output` method refuses others). */
const SCALE = { min: 1, max: 4 } as const;
/** The words' size to begin with: the smallest is 15 points. The Accessibility bead still changes it. */
export const TV_TEXT_SIZE = 1.15;

export const isTv = (env: Record<string, string | undefined> = process.env): boolean => env.DASHI_GREETER_TV === "1";

/** The scale that lays a screen `height` pixels tall out as a TV. */
export function tvScale(height: number): number {
  return Math.min(SCALE.max, Math.max(SCALE.min, height / ROWS));
}
