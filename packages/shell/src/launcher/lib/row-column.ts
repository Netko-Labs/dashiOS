/**
 * One column for what follows the names (D1133; the typographer's `mock-say-it-once`): the details of every row drawn
 * start at one edge, the widest name's, so the list reads as a table. A name wider than the column (one long name among
 * short ones) pushes its own words on instead of widening every row; the column never takes more than its share of the
 * row. Names are measured as their letters' usual widths at the name's size: Metal says a text's width only once drawn,
 * and the column must be known before the rows are. Pure.
 */

import type { Row } from "../row-model.ts";

/** Share of the name's size a letter takes, by kind: narrow letters, wide ones, capitals, the rest (SemiBold). */
const LETTER = { narrow: 0.3, wide: 0.86, capital: 0.68, other: 0.56 } as const;
/** Room past the estimate, so a name a little wider than measured still clears the column. */
const SLACK = 4;
/** The most the names' column takes, at the standard size (scaled with the text size). */
export const COLUMN_MOST = 220;

/** A line's width at `size`, estimated from its letters. */
export function textWidth(text: string, size: number): number {
  let width = 0;
  for (const letter of text) {
    if (/[iljtfr.,:;'’!|( )]/.test(letter)) width += LETTER.narrow;
    else if (/[mwMW]/.test(letter)) width += LETTER.wide;
    else if (/[A-Z]/.test(letter)) width += LETTER.capital;
    else width += LETTER.other;
  }
  return width * size + SLACK;
}

/** Where the details start: the widest name of the rows that have one, capped at `most`; none for fewer than two. */
export function detailColumn(rows: readonly Row[], titleSize: number, most: number): number | undefined {
  const named = rows.filter((row) => row.detail !== undefined && !row.long && !row.question);
  if (named.length < 2) return undefined;
  return Math.min(Math.ceil(Math.max(...named.map((row) => textWidth(row.title, titleSize)))), most);
}
