/**
 * What the lock reads from the widgets' sources (LK-6, LK-9; decisions.md D989, D990): the hub's weather in
 * words, the calendar's next hours, the battery, the timers, what is playing, the agents' runs and what waits
 * for the person, the latest note and the notifications' count, each as plain data; and what the live card's
 * buttons do (play or pause, the next song, a timer paused or let run). The lock decides what shows; nothing
 * here knows it is locked. The clock's time is the widgets' way of writing it.
 */

import { useMemo, useSyncExternalStore } from "react";
import type { Occurrence } from "../shared/calendar/index.ts";
import type { GlyphName } from "../shared/inks/index.ts";
import { useHostAbilities } from "../shared/metal/index.ts";
import type { Battery } from "../system/index.ts";
import { useTally } from "../tally/index.ts";
import { type WidgetHub, widgetHub } from "./hub.ts";
import { clockText, shownNote } from "./lib/data.ts";
import { printsDisplay } from "./lib/numerals.ts";
import { timeLeft } from "./lib/sources/timer.ts";
import { weatherLook } from "./lib/sources/weather.ts";
import type { HubRun } from "./types.ts";

/** The time on the lock's clock: the hours two digits in 24-hour time ("09:05"), as the widgets draw it. */
export function lockTime(now: number, hour24: boolean): string {
  const [hours = "", minutes = ""] = clockText(now, hour24).split(":");
  return `${hour24 ? hours.padStart(2, "0") : hours}:${minutes}`;
}

/** Whether this session's hosts draw the clock's Inter Display (else it is Regular's default face). */
export function useClockDisplay(): boolean {
  return printsDisplay(useHostAbilities());
}

export interface LockSources {
  weather: { place: string; temperature: number; high: number; low: number; words: string; glyph: GlyphName } | null;
  occurrences: readonly Occurrence[];
  battery: Battery | null;
  timers: readonly { id: string; label: string; left: number; endsAt: number | null; since: number }[];
  playing: { title: string; artist: string; player: string; playing: boolean; art: string; since: number } | null;
  runs: readonly { id: string; harnessName: string; steps: number; about: number | null; started: number; asking: boolean }[];
  /** What waits for the person (Dashi's asks): their keys and since when. */
  asks: readonly { key: string; label: string; since: number }[];
  note: { title: string; modified: number } | null;
  /** How many notifications came, never what they say. */
  notifications: number;
}

const NEVER = (): (() => void) => () => {};
/** What a missing hub reads as: one value each, so React sees the same snapshot every time. */
const NONE: readonly HubRun[] = [];
const NOTHING: readonly never[] = [];
const LOADING = { status: "loading" } as const;
const NO_SYSTEM = { battery: null } as const;

function useStore<T>(store: { subscribe(listener: () => void): () => void; getSnapshot(): T } | null | undefined, fallback: T): T {
  const subscribe = useMemo(() => (store ? (listener: () => void) => store.subscribe(listener) : NEVER), [store]);
  const read = useMemo(() => (store ? () => store.getSnapshot() : () => fallback), [store, fallback]);
  return useSyncExternalStore(subscribe, read);
}

/**
 * The sources as the lock reads them at `now`, the minute (read again each minute and when a source changes; the
 * calendar and the notes, which are asked rather than watched, once a minute).
 */
export function useLockSources(now: number, hub: WidgetHub | null = widgetHub()): LockSources {
  const weather = useStore<{ status: string; now?: { place: string; temperature: number; code: number; high: number; low: number } }>(hub?.weather, LOADING);
  const system = useStore(hub?.system, NO_SYSTEM);
  const timers = useStore(hub?.timers, NOTHING);
  const playing = useStore(hub?.media, null);
  const runs = useStore(hub?.runs, NONE);
  const notices = useStore(hub?.notices, NOTHING);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the minute asks the calendar again
  const occurrences = useMemo(() => hub?.occurrences() ?? [], [hub, now]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the minute reads the notes again
  const note = useMemo(() => notesOf(hub), [hub, now]);
  const tally = useTally(hub?.tally);
  const asks = [tally.item, ...tally.standby].filter((item) => item !== null && (item.reason === "asks" || item.key.startsWith("ask:")));
  return {
    weather: weather.now && (weather.status === "ok" || weather.status === "stale") ? { ...weather.now, ...weatherLook(weather.now.code) } : null,
    occurrences,
    battery: system.battery,
    timers: timers.map((timer) => ({ id: timer.id, label: timer.label, left: timeLeft(timer, now), endsAt: timer.endsAt, since: timer.since })),
    playing: playing && {
      title: playing.title,
      artist: playing.artist,
      player: playing.name,
      playing: playing.playing,
      art: playing.art,
      since: playing.since,
    },
    runs: runs
      .filter((run) => run.ended === null)
      .map((run) => ({
        id: run.id,
        harnessName: run.harnessName,
        steps: run.steps.length,
        about: run.about,
        started: run.started,
        asking: run.question !== null,
      })),
    asks: asks.flatMap((item) => (item ? [{ key: item.key, label: item.label, since: item.since }] : [])),
    note,
    notifications: notices.filter((each) => !("closed" in each) || !each.closed).length,
  };
}

/** The latest note, read when asked (the folder is small). */
function notesOf(hub: WidgetHub | null): { title: string; modified: number } | null {
  const note = hub ? shownNote(hub.notes()) : null;
  return note ? { title: note.title, modified: note.modified } : null;
}

/** What the live card's buttons do, without signing in (LK-6): play or pause, the next song, a timer paused or let run. */
export const lockActions = {
  playPause: (hub: WidgetHub | null = widgetHub()): void => void hub?.media.command("PlayPause").catch(() => {}),
  next: (hub: WidgetHub | null = widgetHub()): void => void hub?.media.command("Next").catch(() => {}),
  pauseTimer: (id: string, hub: WidgetHub | null = widgetHub()): void => hub?.timers.pause(id),
  resumeTimer: (id: string, hub: WidgetHub | null = widgetHub()): void => hub?.timers.resume(id),
};
