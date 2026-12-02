/**
 * What every screen of the lock reads besides its widgets (decisions.md D988): the lock's own settings, Reduce
 * Motion and Reduce Transparency, whether a person's photo is behind it, the keyboard's layout and the network
 * for the status, from settings.json and the system's store, as one snapshot that changes only when they do;
 * and the wallpaper the clock takes its colour from.
 */

import { isPhotoPath } from "../../shared/settings/index.ts";
import type { Network } from "../../system/index.ts";
import { DEFAULT_WALLPAPER_MODE, type WallpaperChoice, wallpaperStill } from "../../wallpaper/index.ts";
import type { LockScreenSettings } from "../settings.ts";
import type { LockWallpaper } from "./colours.ts";
import type { LockLook, LockLookState } from "./screen.tsx";
import { layoutLabel } from "./status.tsx";

/** The parts of settings.json the lock reads. */
export interface LockSettingsData {
  lockScreen?: LockScreenSettings;
  appearance?: { reduceMotion?: boolean; reduceTransparency?: boolean };
  keyboard?: { layout?: string };
  wallpaper?: Omit<WallpaperChoice, "mode"> & { mode?: WallpaperChoice["mode"] };
}

interface Store<T> {
  subscribe(listener: () => void): () => void;
  getSnapshot(): T;
}

export interface LookSources {
  settings?: Store<{ data: LockSettingsData }>;
  system?: Store<{ network: Network | null }>;
}

/** The wallpaper choice settings.json holds, whole. */
const choiceOf = (data: LockSettingsData): WallpaperChoice => ({ ...data.wallpaper, mode: data.wallpaper?.mode ?? DEFAULT_WALLPAPER_MODE });

/** The lock's wallpaper: the still its colour is read from, and whether it is a person's photo. */
export function lockWallpaper(data: LockSettingsData): LockWallpaper {
  const choice = choiceOf(data);
  return { still: wallpaperStill(choice), photo: isPhotoPath(choice.path) };
}

/** The snapshot for settings `data` and the `network`. */
export function lookOf(data: LockSettingsData, network: Network | null): LockLookState {
  return {
    lockScreen: data.lockScreen,
    reduceMotion: data.appearance?.reduceMotion === true,
    reduceTransparency: data.appearance?.reduceTransparency === true,
    photo: lockWallpaper(data).photo,
    status: { layout: layoutLabel(data.keyboard?.layout), network },
  };
}

const EMPTY: LockSettingsData = {};

export class LookStore implements LockLook {
  private key = "";
  private state: LockLookState;
  private readonly listeners = new Set<() => void>();
  private stops: (() => void)[] = [];

  constructor(private readonly sources: LookSources) {
    this.state = this.read();
    this.key = JSON.stringify(this.state);
  }

  /** Every screen listens; the settings and the system are listened to once, while any screen does. */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    if (this.listeners.size === 1) {
      const changed = (): void => this.refresh();
      this.stops = [this.sources.settings?.subscribe(changed), this.sources.system?.subscribe(changed)].filter((stop) => stop !== undefined);
      // What changed while nobody listened.
      this.refresh();
    }
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size > 0) return;
      for (const stop of this.stops.splice(0)) stop();
    };
  };

  readonly getSnapshot = (): LockLookState => this.state;

  /** The wallpaper now (the clock's colour reads it when the screen asks). */
  wallpaper(): LockWallpaper {
    return lockWallpaper(this.sources.settings?.getSnapshot().data ?? EMPTY);
  }

  private refresh(): void {
    const next = this.read();
    const key = JSON.stringify(next);
    if (key === this.key) return;
    this.key = key;
    this.state = next;
    for (const listener of [...this.listeners]) listener();
  }

  private read(): LockLookState {
    return lookOf(this.sources.settings?.getSnapshot().data ?? EMPTY, this.sources.system?.getSnapshot().network ?? null);
  }
}
