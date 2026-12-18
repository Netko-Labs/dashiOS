/**
 * Focus on a schedule (Settings › Notifications › On a schedule, D1571): every day from `from` to `to`, Focus turns
 * on by itself, until the schedule's end (`dndFor: "schedule"`, so Control Center says "Until 7:00 AM" and
 * control-center/focus.ts `keepFocusTime` turns it off then). Only the start is an edge it acts on: turned off by
 * hand inside the window, Focus stays off until the next start. A session that starts inside the window starts in
 * Focus. Pure but for the clock.
 */

import type { FlagsStore } from "../shared/control-center/index.ts";
import type { NotificationSettings } from "./settings.ts";

/** How often the schedule looks at the clock. */
const LOOK_MS = 30_000;
const DAY_MS = 86_400_000;

const minutesOf = (text: string | undefined): number | null => {
  const match = text === undefined ? null : /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(text);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};

/** The schedule's window in minutes since midnight, or null when there is none. */
export function focusWindow(settings: NotificationSettings | undefined): { from: number; to: number } | null {
  const from = minutesOf(settings?.from ?? "22:00");
  const to = minutesOf(settings?.to ?? "07:00");
  return settings?.scheduled === true && from !== null && to !== null && from !== to ? { from, to } : null;
}

/** When the window that holds `now` ends (ms), or null when `now` is outside it. It may run past midnight. */
export function windowEnd(window: { from: number; to: number }, now: Date): number | null {
  const minutes = now.getHours() * 60 + now.getMinutes();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const at = (dayOffset: number, minute: number) => new Date(midnight + dayOffset * DAY_MS).setHours(Math.floor(minute / 60), minute % 60, 0, 0);
  if (window.from < window.to) return minutes >= window.from && minutes < window.to ? at(0, window.to) : null;
  if (minutes >= window.from) return at(1, window.to);
  return minutes < window.to ? at(0, window.to) : null;
}

export interface ScheduleClock {
  now(): Date;
  every(fn: () => void, ms: number): () => void;
}

const REAL: ScheduleClock = {
  now: () => new Date(),
  every: (fn, ms) => {
    const timer = setInterval(fn, ms);
    return () => clearInterval(timer);
  },
};

/** Turns Focus on as each scheduled window starts; returns what stops it. */
export function keepFocusSchedule(
  flags: Pick<FlagsStore, "getSnapshot" | "set">,
  settings: () => NotificationSettings | undefined,
  clock: ScheduleClock = REAL,
): () => void {
  let inside = false;
  const tick = () => {
    const window = focusWindow(settings());
    const end = window ? windowEnd(window, clock.now()) : null;
    if (end !== null && !inside && !flags.getSnapshot().dnd) flags.set({ dnd: true, dndUntil: end, dndFor: "schedule" });
    inside = end !== null;
  };
  tick();
  return clock.every(tick, LOOK_MS);
}
