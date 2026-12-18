/**
 * A note's text as it reads, and what a place in it is. Copy gives the words
 * as the page draws them (a heading without its `#`, a link's words without
 * its address, a box for a checklist's `- [ ]`, a table's rows as they are
 * typed), where Copy as Markdown gives the source. A right click in the text
 * says a place, and the menu asks whether it is on a link or in a checklist
 * item. Pure.
 */

import type { Selection } from "./format.ts";
import { CHECK, markup, spanAt } from "./markup.ts";
import { project } from "./project.ts";

/** The words of `body` (or of `selection` in it) as they read. */
export function asItReads(body: string, selection: Selection = { start: 0, end: body.length }): string {
  const start = Math.min(selection.start, selection.end);
  const end = Math.max(selection.start, selection.end);
  const { pieces, display, spans } = project(body, null);
  // A table's row and a rule keep their place with a space the page draws under: they read as typed.
  const typed = new Set(spans.filter((span) => span.kind === "row" || span.kind === "rule").map((span) => span.start));
  let out = "";
  for (const piece of pieces) {
    const from = Math.max(piece.src, start);
    const to = Math.min(piece.srcEnd, end);
    if (to <= from) continue;
    if (piece.kept || typed.has(piece.disp)) out += body.slice(from, to);
    // A marker the page replaces (`-` by a dot, `- [ ]` by a box) reads as what is drawn, when the whole of it is taken.
    else if (from === piece.src && to === piece.srcEnd) out += display.slice(piece.disp, piece.dispEnd);
  }
  return out;
}

/** A link under a place: its address, and where that address is typed (Edit Link selects it). */
export interface LinkAt {
  url: string;
  address: Selection;
}

/** What a right click in the text is on: a link, a checklist item (its line, and whether it is done). */
export interface TextTarget {
  link: LinkAt | null;
  check: { line: number; done: boolean } | null;
}

/** What source offset `at` of `body` is on. */
export function targetAt(body: string, at: number): TextTarget {
  const span = spanAt(markup(body), "link", at);
  // `[words](url)`: the address after the words; a bare address is its own words.
  const bracketed = span !== null && body.slice(span.end, span.end + 2) === "](";
  const link = span && {
    url: span.url,
    address: bracketed ? { start: span.end + 2, end: span.end + 2 + span.url.length } : { start: span.start, end: span.end },
  };
  const line = body.slice(0, at).split("\n").length - 1;
  const item = CHECK.exec(body.split("\n")[line] ?? "");
  return { link, check: item ? { line, done: item[4] !== " " } : null };
}
