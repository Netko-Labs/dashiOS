/**
 * Dashi's own widgets, as the gallery lists them: each one's name, Ristretto
 * colour (CO-11, D843: Calendar red, Timer sky, Weather sapphire, Battery
 * green, Music pink, Notes yellow, System's activity green, Agents mauve; the
 * Rundown and the clocks none), glyph and sizes. An outside extension's
 * widgets are added beside these from its manifest (extension-widgets.ts) and
 * wear no colour: `category` is honoured for first-party widgets only (round
 * five, #30).
 */

import type { WidgetInfo, WidgetKind, WidgetSize } from "./types.ts";

export const DASHI_WIDGETS: readonly WidgetInfo[] = [
  {
    kind: "rundown",
    name: "Rundown",
    colour: null,
    glyph: "cal",
    sizes: ["large", "wide"],
    holdsPrivate: true,
    blurb: "Your day in time order, one row a thing",
  },
  { kind: "clock", name: "Clock", colour: null, glyph: "timer", sizes: ["small", "mini", "compact"], holdsPrivate: false, blurb: "The time, large" },
  { kind: "world", name: "World Clocks", colour: null, glyph: "globe", sizes: ["wide", "small"], holdsPrivate: false, blurb: "The time in the cities you add" },
  {
    kind: "calendar",
    name: "Calendar",
    colour: "red",
    glyph: "cal",
    sizes: ["wide", "small", "compact", "large"],
    holdsPrivate: true,
    blurb: "This week and the day’s events",
  },
  {
    kind: "weather",
    name: "Weather",
    colour: "sapphire",
    glyph: "partly",
    sizes: ["small", "compact", "wide"],
    holdsPrivate: false,
    blurb: "Now, and the next hours",
  },
  {
    kind: "battery",
    name: "Battery",
    colour: "green",
    glyph: "bolt",
    sizes: ["small", "compact"],
    holdsPrivate: false,
    blurb: "Charge, and how long it lasts",
  },
  { kind: "system", name: "Activity", colour: "green", glyph: "cpu", sizes: ["small", "wide"], holdsPrivate: false, blurb: "Processor, memory and graphics" },
  { kind: "media", name: "Music", colour: "pink", glyph: "music", sizes: ["wide", "small"], holdsPrivate: false, blurb: "What is playing" },
  { kind: "timer", name: "Timer", colour: "sky", glyph: "timer", sizes: ["small", "compact", "wide"], holdsPrivate: false, blurb: "Start one in a press" },
  { kind: "notes", name: "Notes", colour: "yellow", glyph: "note", sizes: ["small", "wide"], holdsPrivate: true, blurb: "Your latest note" },
  { kind: "agents", name: "Agents", colour: "mauve", glyph: "spark", sizes: ["small", "wide"], holdsPrivate: true, blurb: "What your agents are doing" },
];

/** What the gallery says under a widget: "wears sapphire" (the colour's name shows only here and on the edit tag, #19). */
export function wearsWords(info: WidgetInfo): string {
  return info.colour === null ? "wears no colour" : `wears ${info.colour}`;
}

/** The tag while resizing: "Weather · sapphire · Small → Wide". */
export function resizeTag(info: WidgetInfo, from: WidgetSize, to: WidgetSize): string {
  const word = (size: WidgetSize) => size.charAt(0).toUpperCase() + size.slice(1);
  return [info.name, ...(info.colour ? [info.colour] : []), `${word(from)} → ${word(to)}`].join(" · ");
}

/** A kind's information, Dashi's or an extension's; null for one that is no longer there. */
export function widgetInfo(kind: WidgetKind, extensions: readonly WidgetInfo[] = []): WidgetInfo | null {
  return DASHI_WIDGETS.find((info) => info.kind === kind) ?? extensions.find((info) => info.kind === kind) ?? null;
}
