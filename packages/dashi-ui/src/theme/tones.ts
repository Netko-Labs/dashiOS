/**
 * Ristretto's colours by the job they do (docs/design.html "Words on glass and on colour", CO-14, CO-16;
 * decisions.md D861): a module names a colour and a job, never a tone. By day a colour's Light tone sits on
 * milk and words take its ink; by night lights and lines keep the bright Dark tone, and whatever carries words
 * or a glyph is the colour's deep tone under white: never black on colour, never a dim wash.
 *
 * - `mark`: a glyph, a dot, a line, a ring, a bar or progress, with no words on it;
 * - `ink`: words in the colour, on a card's white, paper or floored glass (4.5:1 there by day);
 * - `fill` under white words (a chip, a badge, a lit row, a pill, a button): by day its Light tone where white
 *   holds 4.5:1 on it, else its deep tone; by night its deep tone;
 * - `tile` under a white glyph (a Settings pane, a Control Center knob, a sheet's mark): its Light tone by day,
 *   as the frames draw it, its deep glyph tone by night (3:1);
 * - `wash` under the text's words (a chosen row, a highlight): by day its Light tone at 20 % under the text, by
 *   night its deep tone under white (`onWash`).
 */

import { contrast } from "./lib/oklch.ts";
import { RISTRETTO, RISTRETTO_NAMES, RISTRETTO_NEUTRALS, type RistrettoName } from "./ristretto.ts";

/** Words and glyphs on a colour's fill, tile or night wash, in both modes (CO-14). */
export const ON_COLOUR = "#FFFFFF";

/** What one colour paints in one mode. */
export interface Tone {
  mark: string;
  ink: string;
  fill: string;
  tile: string;
  wash: string;
  onWash: string;
}

/** The wash's alpha byte by day: 20 %, the chosen row's (CO-9). */
const WASH = "33";
/** White words on a fill hold this (CO-6). */
const WORDS = 4.5;

const tones = new Map<string, Tone>();

/** `name`'s tones in a mode (cached: a repaint asks again and again). */
export function toneOf(name: RistrettoName, dark: boolean): Tone {
  const key = `${name}|${dark}`;
  const known = tones.get(key);
  if (known) return known;
  const colour = RISTRETTO[name];
  const tone: Tone = dark
    ? { mark: colour.dark, ink: colour.ink.dark, fill: colour.deep.words, tile: colour.deep.glyphs, wash: colour.deep.words, onWash: ON_COLOUR }
    : {
        mark: colour.light,
        ink: colour.ink.light,
        fill: contrast(ON_COLOUR, colour.light) >= WORDS ? colour.light : colour.deep.words,
        tile: colour.light,
        wash: `${colour.light}${WASH}`,
        onWash: RISTRETTO_NEUTRALS.light.text,
      };
  tones.set(key, tone);
  return tone;
}

/**
 * Colour that only tells things apart (CO-16): calendars, tags, reminder lists, a chart's series, a letter
 * standing in for an icon, take Ristretto's colours in this order; overlay is "none".
 */
export const TONE_ORDER = [
  "blue",
  "red",
  "green",
  "peach",
  "mauve",
  "teal",
  "pink",
  "yellow",
  "sapphire",
  "lavender",
  "maroon",
  "sky",
  "flamingo",
  "rosewater",
] as const satisfies readonly RistrettoName[];

/** One of `TONE_ORDER` picked by `key`, the same for the same key (an app's letter tile by its name). */
export function toneFor(key: string): RistrettoName {
  let sum = 0;
  for (const char of key) sum = (sum * 31 + (char.codePointAt(0) ?? 0)) % 9973;
  return TONE_ORDER[sum % TONE_ORDER.length] ?? "overlay";
}

/** Whether `value` names one of Ristretto's fifteen (a calendar's or a tag's stored colour). */
export const isRistrettoName = (value: unknown): value is RistrettoName => typeof value === "string" && (RISTRETTO_NAMES as readonly string[]).includes(value);
