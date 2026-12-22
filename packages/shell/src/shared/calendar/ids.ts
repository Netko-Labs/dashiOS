/**
 * What names a calendar: its id (a calendar is the file `<id>.ics`, so an id
 * is a name a file can take; store.ts checks one before it is joined to a
 * path, whoever sent it) and the color it takes.
 */

import { deltaE, RISTRETTO, type RistrettoName, TONE_ORDER } from "@dashios/ui";
import { cleanName } from "./lib/ics-write.ts";

export const EXTENSION = ".ics";

/** A calendar's id is its file name without ".ics": letters, digits, and `space . _ -` after a first letter or digit. */
export const isCalendarId = (value: unknown): value is string =>
  typeof value === "string" && /^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,79}$/u.test(value) && !value.includes("..") && !/[ .]$/.test(value);

/** A file-name-safe id for a calendar called `name`. */
export function idFor(name: string): string {
  const base = cleanName(name)
    .replace(/[^\p{L}\p{N} ._-]/gu, "")
    .replace(/ {2,}/g, " ")
    .replace(/^[^\p{L}\p{N}]+/u, "")
    .replace(/\.{2,}/g, ".")
    .replace(/[ .]+$/, "")
    .slice(0, 60)
    .replace(/[ .]+$/, "");
  return base === "" ? "Calendar" : base;
}

/**
 * The colors new calendars take in turn, and the ones the calendar sheet
 * offers: Ristretto's fourteen in CO-16's order (blue, red, green, peach…),
 * each written as its Light tone, lowercase as the files keep them. A color a
 * file brings stays in the file and is drawn as the nearest of the fourteen
 * (`calendarTone`).
 */
export const PALETTE: readonly string[] = TONE_ORDER.map((name) => RISTRETTO[name].light.toLowerCase());

/** The one of Ristretto's fourteen a calendar's `#rrggbb` is nearest in OKLab (CO-16, D855): what it is drawn in. */
export function calendarTone(color: string): RistrettoName {
  if (!/^#[0-9a-f]{6}/i.test(color)) return TONE_ORDER[0];
  let best: RistrettoName = TONE_ORDER[0];
  let far = Number.POSITIVE_INFINITY;
  for (const name of TONE_ORDER) {
    const each = Math.min(deltaE(color, RISTRETTO[name].light), deltaE(color, RISTRETTO[name].dark));
    if (each < far) [best, far] = [name, each];
  }
  return best;
}

/** The color the `count`-th new calendar takes. */
export const paletteColor = (count: number): string => PALETTE[count % PALETTE.length] ?? (PALETTE[0] as string);
