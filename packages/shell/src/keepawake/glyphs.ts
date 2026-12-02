/**
 * Keep Awake's glyphs, on Dashi's 16 grid by the Mochi glyph rule (a 1.5
 * stroke, round caps and joins, one soft part at 22 %), drawn in #000 and
 * tinted where they are used (the Svg's `color`). From the approved design
 * (dashi-0.10.0-design/vision-v1/caffeine/src/glyphs.js):
 *
 *  - the coffee bean: off it is an outline with its S-shaped crease; on it
 *    is solid with the crease cut through (even-odd, no mask), as big as the
 *    outline. Not a cup, not a pill, not Dashi's bowl with steam;
 *  - the laptop the lock's battery card draws: the lid option, beside the bean;
 *  - the guards' and Settings' rows: heat, an hourglass, a timer, a monitor.
 */

const svg = (body: string): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${body}</svg>`;
const line = (d: string): string => `<path d="${d}" fill="none" stroke="#000" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`;
const soft = (d: string): string => `<path d="${d}" fill="#000" fill-opacity="0.22" stroke="none"/>`;

/** The bean's outline (an ellipse leaning 40° right) and its crease. */
const BEAN_OUTLINE = "M12.24 2.94A6.6 4.85 -50 0 1 3.76 13.06A6.6 4.85 -50 0 1 12.24 2.94Z";
const BEAN_CREASE = "M4.61 12.04C9.32 11.41 6.68 4.59 11.39 3.96";

/** The solid bean grown by half a stroke, and the crease as a channel cut through it. */
const BEAN_SOLID = "M12.72 2.37A7.35 5.6 -50 0 1 3.28 13.63A7.35 5.6 -50 0 1 12.72 2.37Z";
const BEAN_CHANNEL =
  "M4.63 12.24L5.02 12.33L5.41 12.38L5.79 12.4L6.18 12.38L6.49 12.21L6.77 12.01L7.03 11.79L7.26 11.56L7.47 11.3L7.66 11.04L7.83 10.77" +
  "L7.97 10.5L8.11 10.21L8.23 9.93L8.34 9.64L8.43 9.35L8.53 9.07L8.61 8.78L8.69 8.5L8.77 8.21L8.85 7.94L8.93 7.67L9 7.4L9.09 7.14L9.17 6.9" +
  "L9.26 6.66L9.35 6.44L9.45 6.22L9.56 6.02L9.67 5.84L9.8 5.67L9.92 5.52L10.06 5.38L10.21 5.25L10.37 5.13L10.55 5.02L10.69 4.8L10.89 4.57" +
  "L11.13 4.36L11.42 4.15L11.37 3.76L10.98 3.67L10.59 3.62L10.21 3.6L9.82 3.62L9.51 3.79L9.23 3.99L8.97 4.21L8.74 4.44L8.53 4.7L8.34 4.96" +
  "L8.17 5.23L8.03 5.5L7.89 5.79L7.77 6.07L7.66 6.36L7.57 6.65L7.47 6.93L7.39 7.22L7.31 7.5L7.23 7.79L7.15 8.06L7.07 8.33L7 8.6L6.91 8.86" +
  "L6.83 9.1L6.74 9.34L6.65 9.56L6.55 9.78L6.44 9.98L6.33 10.16L6.2 10.33L6.08 10.48L5.94 10.62L5.79 10.75L5.63 10.87L5.45 10.98L5.31 11.2" +
  "L5.11 11.43L4.87 11.64L4.58 11.85Z";

/** Keep Awake off: the bean's outline. */
export const BEAN = svg(line(BEAN_OUTLINE) + line(BEAN_CREASE));

/** Keep Awake on: the bean, solid, its crease cut through. */
export const BEAN_ON = svg(`<path d="${BEAN_SOLID}${BEAN_CHANNEL}" fill="#000" fill-rule="evenodd" stroke="none"/>`);

/** The bean for a state. */
export const beanGlyph = (on: boolean): string => (on ? BEAN_ON : BEAN);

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
