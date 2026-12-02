/**
 * The clock's colours for each screen (LK-2; decisions.md D987): worked out when the wallpaper, the mode or the
 * screen's size changes, never as the minutes turn, and kept. Until a still is read (or when it can't be) the
 * clock is mauve's glass. A person's photo is dimmed a fifth by night (while it follows Light and Dark) before its
 * colour is read, as the lock shows it; Dashi's own are read in the mode's look. Whether the wallpaper is light
 * decides Reduce Transparency's solid clock (black on a light one).
 */

import { useSyncExternalStore } from "react";
import type { WallpaperStill } from "../../wallpaper/index.ts";
import { type ClockGlass, clockGlass, dimmed, type Still } from "./clock-colour.ts";
import { clockBox } from "./glass-clock.tsx";
import { restClock } from "./layout.ts";
import { type ReadStill, stillSize } from "./still.ts";

/** The wallpaper behind the lock: the still its colour is read from, whether it is a person's photo, and whether the night dims it. */
export interface LockWallpaper {
  still: WallpaperStill;
  photo: boolean;
  /** Read a fifth darker, as the lock shows it: a photo by night while it follows Light and Dark. */
  dim?: boolean;
}

export interface ScreenGlass {
  glass: ClockGlass;
  /** Mostly light under the clock: Reduce Transparency's clock is black there. */
  light: boolean;
}

type Mode = "light" | "dark";

/** How light a still is on average (relative luminance, 0 to 1). */
function lightness(still: Still): number {
  let sum = 0;
  for (let i = 0; i + 2 < still.rgb.length; i += 3)
    sum += (0.2126 * (still.rgb[i] ?? 0) + 0.7152 * (still.rgb[i + 1] ?? 0) + 0.0722 * (still.rgb[i + 2] ?? 0)) / 255;
  return sum / Math.max(1, still.rgb.length / 3);
}

export class ClockColours {
  private readonly kept = new Map<string, ScreenGlass>();
  private readonly reading = new Set<string>();
  private readonly listeners = new Set<() => void>();
  private version = 0;

  constructor(
    private readonly wallpaper: (dark: boolean) => LockWallpaper,
    private readonly read: ReadStill,
  ) {}

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getVersion = (): number => this.version;

  /** The glass for a screen `width` × `height` in `mode`: kept, or mauve's while it is read. */
  for(width: number, height: number, mode: Mode): ScreenGlass {
    const wallpaper = this.wallpaper(mode === "dark");
    const key = JSON.stringify([wallpaper, mode, Math.round(width), Math.round(height)]);
    const kept = this.kept.get(key);
    if (kept) return kept;
    if (!this.reading.has(key)) void this.work(key, wallpaper, width, height, mode);
    return { glass: clockGlass(null, mode, clockBox(restClock(height), width, height)), light: mode === "light" };
  }

  private async work(key: string, wallpaper: LockWallpaper, width: number, height: number, mode: Mode): Promise<void> {
    this.reading.add(key);
    const size = stillSize(width, height);
    const rgb = await this.read(wallpaper.still, size.width, size.height).catch(() => null);
    const raw: Still | null = rgb ? { ...size, rgb } : null;
    const still = raw && wallpaper.dim === true ? dimmed(raw) : raw;
    this.kept.set(key, {
      glass: clockGlass(still, mode, clockBox(restClock(height), width, height)),
      light: still ? lightness(still) > 0.5 : mode === "light",
    });
    this.reading.delete(key);
    this.version += 1;
    for (const listener of [...this.listeners]) listener();
  }
}

/** The glass for this screen, drawn again once its colours are read. */
export function useScreenGlass(colours: ClockColours | null, width: number, height: number, mode: Mode): ScreenGlass | null {
  useSyncExternalStore(colours?.subscribe ?? NEVER, colours?.getVersion ?? ZERO);
  return colours && width > 0 ? colours.for(width, height, mode) : null;
}

const NEVER = (): (() => void) => () => {};
const ZERO = (): number => 0;
