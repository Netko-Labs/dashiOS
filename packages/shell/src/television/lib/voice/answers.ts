/**
 * What Dashi answers on a TV by itself (commands.ts): the time, the date, and what is on today, read from the person's
 * calendars as Calendar keeps them (shared/calendar), never through the app. Pure but for the reading.
 */

import { addDays, type Calendar, CalendarStore, dayOf, defaultRoot, instantOf, type Occurrence, occurrencesIn } from "../../../shared/calendar/index.ts";
import { type ClockPrefs, formatLongDay, formatTime } from "../../../shared/time/index.ts";
import type { Outcome } from "./types.ts";

/** The card lists this many; the answer says the first `SAID`. */
const LISTED = 5;
const SAID = 3;

export const timeAnswer = (now: Date, prefs: ClockPrefs): Outcome => ({ kind: "answer", answer: `It’s ${formatTime(now, prefs)}.` });

export const dateAnswer = (now: Date, prefs: ClockPrefs): Outcome => ({ kind: "answer", answer: `It’s ${formatLongDay(now, prefs)}.` });

/** Every calendar the person has (Calendar's folder); none when it can't be read. */
export function readCalendars(root: string = defaultRoot()): Calendar[] {
  try {
    return new CalendarStore(root).scan().calendars;
  } catch {
    return [];
  }
}

const when = (occurrence: Occurrence, prefs: ClockPrefs): string => (occurrence.event.allDay ? "All day" : formatTime(instantOf(occurrence.start), prefs));

/** "Standup at 10:00" or "Laura's birthday" (all day). */
const spoken = (occurrence: Occurrence, prefs: ClockPrefs): string =>
  occurrence.event.allDay ? occurrence.event.title : `${occurrence.event.title} at ${formatTime(instantOf(occurrence.start), prefs)}`;

const listed = (items: readonly string[]): string => (items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);

/** Today's events still to come (all-day ones too), said and shown on a card. */
export function todayAnswer(calendars: readonly Calendar[], now: Date, prefs: ClockPrefs): Outcome {
  const day = dayOf(now);
  const left = occurrencesIn(calendars, day, addDays(day, 1)).filter((each) => each.event.allDay || instantOf(each.end).getTime() > now.getTime());
  if (left.length === 0) return { kind: "answer", answer: "Nothing’s on your calendar for the rest of today." };
  const count = left.length === 1 ? "one thing" : `${left.length} things`;
  const said = left.slice(0, SAID).map((each) => spoken(each, prefs));
  if (left.length > SAID) said.push(`${left.length - SAID} more`);
  return {
    kind: "answer",
    answer: `You have ${count} today: ${listed(said)}.`,
    card: {
      title: `Today · ${formatLongDay(now, prefs)}`,
      rows: left.slice(0, LISTED).map((each) => ({ id: `${each.event.uid}@${each.start}`, when: when(each, prefs), what: each.event.title })),
    },
  };
}
