/**
 * How the live page draws a note: the spans of what its field shows
 * (project.ts) as the styled runs a Metal text field takes, in Dashi's type
 * scale (sizes.ts) and its palette. On the caret's lines markers are the
 * disabled ink, so `**` and `#` stay in the text but step back; elsewhere a
 * bullet's dot is muted, a table's rows and a rule's place have no ink (the
 * page draws them under the field), and a
 * ticked box is success's green (done is not chosen); the search's words
 * sit on Find's yellow (CO-16: a 40 % wash under the text by day, the deep
 * tone under white by night). Which runs take a press (a box, a link) comes
 * back beside them. Pure.
 */

import { CLEAR, type Palette, WEIGHT } from "@dashios/ui";
import type { TextRun } from "@mirinjs/metal";
import type { Selection } from "./format.ts";
import type { Span } from "./markup.ts";
import type { Shown } from "./project.ts";
import { bodySize, captionSize, headingSize } from "./sizes.ts";

export type Ink = Pick<Palette, "textMuted" | "textDisabled" | "success" | "button" | "findWash" | "onWash">;

/** A span that takes a press: a checklist box, or a link. */
export type Pressable = Extract<Span, { kind: "box" | "link" }>;

export interface Look {
  runs: TextRun[];
  /** By run index: the span a press on that run is for. */
  pressable: ReadonlyMap<number, Pressable>;
}

/** The size a table's row placeholder is drawn at, so the row is as tall as the drawn table's. */
export type RowSize = (table: number, rows: number) => number;

function runOf(span: Shown, ink: Ink, rowSize: RowSize, size: number): TextRun | null {
  const at = { start: span.start, end: span.end };
  switch (span.kind) {
    case "bullet":
      return { ...at, color: ink.textMuted };
    case "label":
      return { ...at, color: ink.textMuted, fontSize: captionSize(size) };
    case "fenced":
      return { ...at, fontFamily: "monospace" };
    case "rule":
      // No ink: a rule's place, drawn under the field.
      return { ...at, color: CLEAR };
    case "row":
      return { ...at, color: CLEAR, fontSize: rowSize(span.table, span.rows) };
    case "marker":
      return { ...at, color: ink.textDisabled };
    case "heading":
      return { ...at, fontWeight: WEIGHT.bold, fontSize: headingSize(span.level, size) };
    case "bold":
      return { ...at, fontWeight: WEIGHT.bold };
    case "italic":
      return { ...at, fontStyle: "italic" };
    case "strike":
      return { ...at, textDecorationLine: "line-through" };
    case "code":
      return { ...at, backgroundColor: ink.button, fontFamily: "monospace" };
    case "quote":
      return { ...at, color: ink.textMuted, fontStyle: "italic" };
    case "done":
      return { ...at, color: ink.textMuted, textDecorationLine: "line-through" };
    case "box":
      return { ...at, color: span.checked ? ink.success : ink.textMuted, fontWeight: WEIGHT.bold, press: true };
    case "link":
      return { ...at, textDecorationLine: "underline", press: true };
  }
}

/** The runs for `spans`, then Find's yellow under each of `matches`, its words the wash's (white by night). */
/** The runs of `spans` in `ink`, its labels and headings at text size `size` (TY-3, D1253). */
export function lookOf(spans: readonly Shown[], ink: Ink, matches: readonly Selection[] = [], rowSize: RowSize = () => bodySize(), size = 1): Look {
  const runs: TextRun[] = [];
  const pressable = new Map<number, Pressable>();
  for (const span of spans) {
    const run = runOf(span, ink, rowSize, size);
    if (!run || run.end <= run.start) continue;
    if (span.kind === "box" || span.kind === "link") pressable.set(runs.length, span);
    runs.push(run);
  }
  for (const match of matches) runs.push({ start: match.start, end: match.end, backgroundColor: ink.findWash, color: ink.onWash });
  return { runs, pressable };
}
