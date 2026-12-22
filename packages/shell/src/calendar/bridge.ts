/**
 * How the notification center's month reaches the calendar: which days have
 * events (to mark with a dot), each calendar's colour, and opening Calendar on a day. The shell sets
 * the bridge when it starts the calendar service (index.ts); without it (a
 * test, a development run that starts nothing) the month is plain.
 */

import type { RistrettoName } from "@dashios/ui";
import { useMemo, useSyncExternalStore } from "react";
import type { Day, Occurrence } from "../shared/calendar/index.ts";

export interface CalendarBridge {
  busyDays(from: Day, to: Day): Set<Day>;
  /** The occurrences in [from, to), hidden calendars left out, in time order. */
  occurrences(from: Day, to: Day): Occurrence[];
  /** A calendar's colour as it is drawn (CO-16), or null for one it doesn't have: its events' dots (NO-3). */
  colourOf(calendarId: string): RistrettoName | null;
  subscribe(listener: () => void): () => void;
  getVersion(): number;
  openDay(day: Day): void;
}

let current: CalendarBridge | null = null;

export function setCalendarBridge(bridge: CalendarBridge | null): void {
  current = bridge;
}

export const calendarBridge = (): CalendarBridge | null => current;

const NO_DAYS: ReadonlySet<Day> = new Set();
const never = (): (() => void) => () => {};

/** The days in [from, to) that have events, repainting when the calendars change. */
export function useBusyDays(from: Day, to: Day): ReadonlySet<Day> {
  const bridge = current;
  const version = useSyncExternalStore(bridge?.subscribe ?? never, bridge?.getVersion ?? (() => 0));
  // biome-ignore lint/correctness/useExhaustiveDependencies: `version` is the bridge's change counter
  return useMemo(() => bridge?.busyDays(from, to) ?? NO_DAYS, [bridge, version, from, to]);
}
