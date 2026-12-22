import { ON_COLOUR, toneOf } from "@dashios/ui";
import { calendarTone } from "../../../src/shared/calendar/index.ts";

/**
 * Calendar colours on the screen (CO-16, CO-14): a calendar's stored colour is drawn as the nearest of Ristretto's
 * fourteen, in the mode in use: a bar under its title is the colour's fill under white (its Light tone where white
 * holds 4.5:1, else its deep tone; by night its deep tone), a dot or an edge its mark, a block by day a wash of it
 * under the text and by night its deep tone under white.
 */

/** The colour's fill under a bar's title (an all-day event, a month's bar): white words on it in both modes. */
export const barFill = (color: string, dark: boolean): string => toneOf(calendarTone(color), dark).fill;

/** Words on a calendar's fill: white (CO-14: never black on colour, a yellow by day on its deep tone). */
export const inkOn = (): string => ON_COLOUR;

/** A dot or an edge in a calendar's colour: its Light tone by day, its Dark tone by night. */
export const markOf = (color: string, dark: boolean): string => toneOf(calendarTone(color), dark).mark;

/** A tile under a white glyph (the sidebar's calendars): its Light tone by day, its deep glyph tone by night. */
export const tileOf = (color: string, dark: boolean): string => toneOf(calendarTone(color), dark).tile;

/** A block's ground by night: the colour's deep tone, white words on it (never a dim wash, CO-14). */
export const deepOf = (color: string): string => toneOf(calendarTone(color), true).fill;

/** `color` at `alpha` (0 to 1) as #RRGGBBAA. */
export function tint(color: string, alpha: number): string {
  const byte = Math.max(0, Math.min(255, Math.round(alpha * 255)));
  return `${color.slice(0, 7)}${byte.toString(16).padStart(2, "0")}`;
}

/** `color` at `alpha` (0 to 1) laid on `ground`, as one solid #RRGGBB: what `tint` shows there, but nothing under it shows through. */
export function over(color: string, alpha: number, ground: string): string {
  const parts = (hex: string): number[] => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) || 0);
  const [top, under] = [parts(color), parts(ground)];
  const a = Math.max(0, Math.min(1, alpha));
  return `#${top
    .map((value, index) =>
      Math.round(value * a + (under[index] ?? 0) * (1 - a))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}
