/**
 * Keep Awake's glyphs, on Dashi's 16 grid by the Mochi glyph rule (a 1.5
 * stroke, round caps and joins, one soft part at 22 %), drawn in #000 and
 * tinted where they are used (the Svg's `color`). From the approved design
 * (dashi-0.10.0-design/vision-v1/caffeine/src/glyphs.js), but for its sign:
 *
 *  - Dashi's own bowl with steam (the kit's, drawn once; M6, D1191) in the
 *    coffee bean's place, the brand roast's mock-signs: steam lit while on,
 *    an empty bowl while off;
 *  - the laptop the lock's battery card draws: the lid option, beside the bowl;
 *  - the guards' and Settings' rows: heat, an hourglass, a timer, a monitor.
 */

import { BOWL, BOWL_STEAM } from "@dashios/ui";

const svg = (body: string): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${body}</svg>`;
const line = (d: string): string => `<path d="${d}" fill="none" stroke="#000" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`;
const soft = (d: string): string => `<path d="${d}" fill="#000" fill-opacity="0.22" stroke="none"/>`;

/** Keep Awake's sign is Dashi's bowl (M6, decisions.md D1191): steam while on, an empty bowl while off, in one colour (a knob's white, a Settings row). The bar draws its bowl and steam in their own colours (`Bowl`). */
export const bowlGlyph = (on: boolean): string => (on ? BOWL_STEAM : BOWL);

const SCREEN = "M4.5 3.25H11.5A1.25 1.25 0 0 1 12.75 4.5V9A1.25 1.25 0 0 1 11.5 10.25H4.5A1.25 1.25 0 0 1 3.25 9V4.5A1.25 1.25 0 0 1 4.5 3.25Z";

/** The lid option: a laptop from the front, its screen soft, its base a line. */
export const LAPTOP = svg(
  soft("M4.25 3.25H11.75A1 1 0 0 1 12.75 4.25V9.25A1 1 0 0 1 11.75 10.25H4.25A1 1 0 0 1 3.25 9.25V4.25A1 1 0 0 1 4.25 3.25Z") +
    line(SCREEN) +
    line("M1.5 12.75H14.5"),
);

/** The heat guard: a thermometer. */
export const HEAT = svg(soft("M8 9.2a2.75 2.75 0 1 0 0.01 0Z") + line("M6.6 9.45V3.4a1.4 1.4 0 0 1 2.8 0V9.45a2.75 2.75 0 1 1-2.8 0Z") + line("M8 6.25V11.4"));

/** The time limit shut on battery: an hourglass. */
export const HOURGLASS = svg(
  line("M3.75 1.75H12.25M3.75 14.25H12.25") +
    soft("M5.4 12.6Q8 9.9 10.6 12.6V13.5H5.4Z") +
    line("M4.9 1.75V3.4Q4.9 5.6 8 8Q11.1 5.6 11.1 3.4V1.75M4.9 14.25V12.6Q4.9 10.4 8 8Q11.1 10.4 11.1 12.6V14.25"),
);

/** When it is turned on: a timer. */
export const TIMER = svg(line("M8 4.25a5 5 0 1 0 0.01 0Z") + line("M6.25 1.75H9.75M8 6.25V9.25L9.9 10.5") + line("M12.4 4.35L13.25 3.5"));

/** A monitor attached. */
export const MONITOR = svg(
  soft("M3.5 2.25H12.5A1.75 1.75 0 0 1 14.25 4V9A1.75 1.75 0 0 1 12.5 10.75H3.5A1.75 1.75 0 0 1 1.75 9V4A1.75 1.75 0 0 1 3.5 2.25Z") +
    line("M3.5 2.25H12.5A1.75 1.75 0 0 1 14.25 4V9A1.75 1.75 0 0 1 12.5 10.75H3.5A1.75 1.75 0 0 1 1.75 9V4A1.75 1.75 0 0 1 3.5 2.25Z") +
    line("M5.5 13.75H10.5M8 10.75V13.75"),
);
