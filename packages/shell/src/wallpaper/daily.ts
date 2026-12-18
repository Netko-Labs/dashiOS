/**
 * Change every day (design.html WP-3): each new day the wallpaper moves to the next in Settings' order (the Yuzu prints,
 * then the photos the person added that are still there), once, at the first look after midnight. The day it moved
 * is kept (`changedOn`), so a restart, or a machine asleep through midnight, moves it once, not again. Turned on, the
 * wallpaper of today stays; tomorrow's is the next.
 */

import { statSync } from "node:fs";
import { BUNDLED, DEFAULT_WALLPAPER, selectedRef, type WallpaperChoice } from "./catalog.ts";
import { patchFor } from "./tiles.ts";

/** A day as `changedOn` holds it: the local date, YYYY-MM-DD. */
export function dayOf(date: Date): string {
  const two = (n: number): string => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** The one after `current` in `refs`, round to the first (the default when `current` is not one of them). */
export function nextRef(current: string, refs: readonly string[]): string {
  const at = refs.indexOf(current);
  return refs[(at + 1) % refs.length] ?? DEFAULT_WALLPAPER;
}

const isFile = (path: string): boolean => {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
};

/** What a day writes to `appearance.wallpaper`: the day, and the wallpaper it moved to. */
export interface DailyChange {
  changedOn: string;
  kind?: "picture" | "video";
  path?: string | undefined;
  video?: string;
}

/** What the day asks of `appearance.wallpaper`: nothing, today to remember (just turned on), or the next wallpaper. */
export function dailyPatch(
  choice: WallpaperChoice & { photos?: readonly string[] | undefined },
  today: string,
  exists: (path: string) => boolean = isFile,
): DailyChange | null {
  if (choice.daily !== true || choice.changedOn === today) return null;
  if (choice.changedOn === undefined) return { changedOn: today };
  const refs = [...BUNDLED.map((entry) => entry.id), ...(choice.photos ?? []).filter(exists)];
  // A video moves to Dashi's first: the days go round the pictures.
  const current = choice.kind === "video" ? "" : selectedRef(choice);
  return { ...patchFor(nextRef(current, refs)), changedOn: today };
}

/** Where the wallpaper's settings come from and go. */
export interface DailyHost {
  wallpaper(): WallpaperChoice & { photos?: readonly string[] | undefined };
  patch(changes: DailyChange): void;
  subscribe(listener: () => void): () => void;
}

export interface DailyClock {
  now(): Date;
  every(run: () => void, ms: number): () => void;
}

const realClock: DailyClock = {
  now: () => new Date(),
  every: (run, ms) => {
    const timer = setInterval(run, ms);
    return () => clearInterval(timer);
  },
};

/** How often it looks at the date: a machine that slept through midnight moves within this of waking. */
const LOOK_EVERY_MS = 10 * 60 * 1000;

/** Looks now, whenever the settings change, and every ten minutes; returns the stop. */
export function startDailyWallpaper(host: DailyHost, clock: DailyClock = realClock, exists: (path: string) => boolean = isFile): () => void {
  const look = (): void => {
    const patch = dailyPatch(host.wallpaper(), dayOf(clock.now()), exists);
    if (patch) host.patch(patch);
  };
  look();
  const unsubscribe = host.subscribe(look);
  const stopTimer = clock.every(look, LOOK_EVERY_MS);
  return () => {
    unsubscribe();
    stopTimer();
  };
}
