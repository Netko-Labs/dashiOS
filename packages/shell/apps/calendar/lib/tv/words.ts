/**
 * What Calendar says on a TV (model.ts): each page's title and lines, an event as a row and as a page of its own, and
 * the question before one is deleted. The desktop's own words for a time, a repeat and an alert (format.ts), in the
 * region's formats. Pure.
 */

import type { TvListRow } from "@dashi/ui/tv";
import { addDays, type Calendar, type Day, dayPart, type Occurrence, parseDay } from "../../../../src/shared/calendar/index.ts";
import type { ClockPrefs } from "../../../../src/shared/time/index.ts";
import { markOf } from "../colors.ts";
import { alertLabel, monthTitle, repeatSummary, timeSpan, titleOf } from "../format.ts";
import type { TvCalendarView } from "./model.ts";

/** Between a page and what it is in, and between two things said of one. */
const STEP = "  ›  ";
const AND = "  ·  ";
/** The desktop's words for an event with no hours (format.ts, `timeSpan`). */
const ALL_DAY = "All day";

/** "Friday, December 18": a day in words, without its year (the page's title has it). */
export function dayWords(day: Day, prefs: ClockPrefs): string {
  const time = parseDay(day);
  if (time === null) return day;
  const options: Intl.DateTimeFormatOptions = { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" };
  try {
    return new Intl.DateTimeFormat(prefs.locale, options).format(new Date(time));
  } catch {
    return new Intl.DateTimeFormat("en-US", options).format(new Date(time));
  }
}

/** "Today", "Tomorrow" or "Yesterday" for a day next to today; null for any other. */
export function nearName(day: Day, today: Day): string | null {
  if (day === today) return "Today";
  if (day === addDays(today, 1)) return "Tomorrow";
  return day === addDays(today, -1) ? "Yesterday" : null;
}

/** When an occurrence happens, on its row: the desktop's words for the span. */
const when = (occurrence: Occurrence, prefs: ClockPrefs): string => timeSpan(occurrence.event, occurrence.start, occurrence.end, prefs);

/**
 * An occurrence as a row: its name over when it is, where when it says (and `place` has the room for), and the
 * calendar it is in, after that calendar's colour.
 */
export function rowOf(occurrence: Occurrence, calendar: Calendar | undefined, prefs: ClockPrefs, place = true): TvListRow {
  const where = place ? occurrence.event.location.trim() : "";
  return {
    id: `${occurrence.calendarId}/${occurrence.event.uid}/${occurrence.recurrenceId ?? ""}`,
    name: titleOf(occurrence.event),
    about: [when(occurrence, prefs), ...(where === "" ? [] : [where]), ...(calendar ? [calendar.name] : [])].join(AND),
    // A TV's pages are Dark's.
    ...(calendar ? { mark: markOf(calendar.color, true) } : {}),
  };
}

export interface TvEventPage {
  /** Its day, or the days it spans: the page's title is its name. */
  summary: string;
  /** Its time within the day. */
  byline: string;
  /** How it repeats; null when it happens once. */
  status: string | null;
  facts: { label: string; value: string }[];
  /** Its notes, a line each. */
  body: string[];
}

/** An occurrence on a page of its own. */
export function eventPage(occurrence: Occurrence, calendar: Calendar | undefined, prefs: ClockPrefs): TvEventPage {
  const { event, start, end } = occurrence;
  const span = when(occurrence, prefs);
  // A span over several days names them itself; one within a day is said under its day.
  const lastDay = event.allDay ? addDays(dayPart(end), -1) : dayPart(end);
  const days = lastDay > dayPart(start);
  const place = event.location.trim();
  return {
    summary: days ? span : dayWords(dayPart(start), prefs),
    byline: days ? (event.allDay ? ALL_DAY : "") : span,
    status: repeatSummary(event, prefs),
    facts: [
      ...(calendar ? [{ label: "Calendar", value: calendar.name }] : []),
      ...(place === "" ? [] : [{ label: "Where", value: place }]),
      ...(event.alert === null ? [] : [{ label: "Alert", value: alertLabel(event.alert, event.allDay) }]),
    ],
    body: event.notes
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line !== ""),
  };
}

/** The question before an event is deleted. A TV has no Edit › Undo to bring it back, and says so. */
export function askWords(occurrence: Occurrence, calendar: Calendar | undefined): { question: string; lines: string[] } {
  const question = `Delete “${titleOf(occurrence.event)}”?`;
  if (occurrence.recurrenceId !== null) {
    return { question, lines: ["It repeats: delete this one, this and the ones after it, or all of them?", "It can’t be brought back from here."] };
  }
  return {
    question,
    lines: [calendar ? `It is taken out of “${calendar.name}”, and can’t be brought back from here.` : "It can’t be brought back from here."],
  };
}

/** What the chosen day's list says with nothing on it; with no event anywhere, where calendars come from. */
export function emptyWords(view: Pick<TvCalendarView, "bare">, folder: string): string[] {
  if (!view.bare) return ["Nothing on this day"];
  return ["Nothing in your calendars yet.", `A calendar is an .ics file in ${folder}: one put there shows here.`];
}

/** Adding an event from a sofa: the row after a day's events, and the page its name is typed on. */
export const NEW_EVENT = {
  row: { id: "new", name: "New event…", about: "All day, named with the remote" },
  title: "New event",
  placeholder: "Name",
  submit: "Add",
  /** Over the row on a day with nothing else. */
  alone: "Nothing on this day",
} as const;

const HINTS = {
  month: "Center opens the day  ·  Back goes to the home screen",
  away: "Center opens the day  ·  Back goes to today",
  day: "Center opens  ·  Left and Right change the day  ·  Back goes to the month",
  typing: "Center types  ·  Back erases, then goes back to the day",
  event: "Center chooses  ·  Back goes to the day",
  ask: "Center chooses  ·  Back cancels",
} as const;

export interface TvCalendarWords {
  title: string;
  /** Under the title: the chosen day, or what this page is in. */
  where: string;
  hint: string;
  /** Where the ring is among a day's events ("2 of 5"); null on the other pages. */
  count: string | null;
}

/** A page's title, the line under it and the bottom line. */
export function pageWords(view: TvCalendarView, prefs: ClockPrefs): TvCalendarWords {
  const month = monthTitle(view.anchor, prefs);
  const day = dayWords(view.selected, prefs);
  const near = nearName(view.selected, view.today);
  const hint = (words: string): string => view.error ?? words;
  if (view.level === "month") {
    const away = view.selected.slice(0, 7) !== view.today.slice(0, 7);
    return { title: month, where: near ? `${near}${AND}${day}` : day, hint: hint(away ? HINTS.away : HINTS.month), count: null };
  }
  if (view.level === "day") {
    // The row that adds an event is not one of the day's.
    const count = view.row < view.events.length ? `${view.row + 1} of ${view.events.length}` : null;
    return { title: day, where: near ? `${month}${AND}${near}` : month, hint: hint(HINTS.day), count };
  }
  if (view.level === "typing") return { title: NEW_EVENT.title, where: `${month}${STEP}${day}`, hint: hint(HINTS.typing), count: null };
  const title = view.event ? titleOf(view.event.event) : day;
  return { title, where: `${month}${STEP}${day}`, hint: hint(view.level === "ask" ? HINTS.ask : HINTS.event), count: null };
}
