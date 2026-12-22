/**
 * The clock's colours for each screen (LK-2; decisions.md D987): worked out when the wallpaper, the mode or the
 * screen's size changes, never as the minutes turn, and kept. Until a still is read (or when it can't be) the
 * clock is mauve's glass. A person's photo is dimmed a fifth by night (while it follows Light and Dark) before its
 * colour is read, as the lock shows it; Dashi's own are read in the mode's look. Whether the wallpaper is light
 * decides Reduce Transparency's solid clock (black on a light one). Over a photo that fills the screen and fails the
 * clock, the plate is the photo's frost (frost.ts, D1254): its SVG is written once (`frosts`) for the host to draw;
 * when it can't be, the plate is a wash.
 */

import { figureSize, LOCK_CLOCK, LOCK_SCREEN } from "@dashios/ui";
import { useSyncExternalStore } from "react";
import { PHOTO_NIGHT_DIM, type WallpaperStill } from "../../wallpaper/index.ts";
import { type ClockGlass, clockGlass, dimmed, type Still } from "./clock-colour.ts";
import { frostedStill, frostMarkup, plateBox } from "./frost.ts";
import { CLOCK_EMS, clockBox } from "./glass-clock.tsx";
import { restClock } from "./layout.ts";
import { type ReadStill, stillSize } from "./still.ts";

/** Writes a frost's SVG where the host can read it; gives its path, or null when it can't (frost-file.ts). */
export type WriteFrost = (markup: string) => Promise<string | null>;

/** The wallpaper behind the lock: the still its colour is read from, whether it is a person's photo, and whether the night dims it. */
export interface LockWallpaper {
  still: WallpaperStill;
  photo: boolean;
  /** Read a fifth darker, as the lock shows it: a photo by night while it follows Light and Dark. */
  dim?: boolean;
  /** The photo fills the screen, centred (its fill mode), so its frost can be laid where the photo is (D1254). */
  fills?: boolean;
}

export interface ScreenGlass {
  glass: ClockGlass;
  /** Mostly light under the clock: Reduce Transparency's clock is black there. */
  light: boolean;
  /** The frost's SVG file the plate draws, when `glass.frost` (D1254); null: a wash, or no plate. */
  frost: string | null;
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
    /** Where a frost's SVG goes; without one the plate is always a wash. */
    private readonly frosts: WriteFrost | null = null,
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
    return { glass: clockGlass(null, mode, clockBox(restClock(height), width, height)), light: mode === "light", frost: null };
  }

  private async work(key: string, wallpaper: LockWallpaper, width: number, height: number, mode: Mode): Promise<void> {
    this.reading.add(key);
    const size = stillSize(width, height);
    const rgb = await this.read(wallpaper.still, size.width, size.height).catch(() => null);
    const raw: Still | null = rgb ? { ...size, rgb } : null;
    const still = raw && wallpaper.dim === true ? dimmed(raw) : raw;
    const { glass, frost } = await this.plated(still, wallpaper, width, height, mode);
    this.kept.set(key, { glass, light: still ? lightness(still) > 0.5 : mode === "light", frost });
    this.reading.delete(key);
    this.version += 1;
    for (const listener of [...this.listeners]) listener();
  }

  /**
   * The glass and its plate: over a photo that fills the screen, the photo's frost where the clock fails (its SVG
   * written for the host), floored on the still blurred as the frost blurs it; a wash when the frost can't be.
   */
  private async plated(
    still: Still | null,
    wallpaper: LockWallpaper,
    width: number,
    height: number,
    mode: Mode,
  ): Promise<{ glass: ClockGlass; frost: string | null }> {
    const box = clockBox(restClock(height), width, height);
    const photo = wallpaper.fills === true && "image" in wallpaper.still ? wallpaper.still.image : null;
    if (!still || !photo || !this.frosts) return { glass: clockGlass(still, mode, box), frost: null };
    const sigma = (LOCK_SCREEN.clockColour.plate.frost.blur * still.width) / Math.max(1, width);
    const glass = clockGlass(still, mode, box, frostedStill(still, sigma));
    if (!glass.frost) return { glass, frost: null };
    const frost = await this.frosts(frostOf(photo, width, height, mode, glass.plate, wallpaper.dim === true)).catch(() => null);
    return frost ? { glass, frost } : { glass: clockGlass(still, mode, box), frost: null };
  }
}

/** The frost's SVG for a screen: the photo as it fills the screen, under the clock at rest, at the tint `alpha` (D1254). */
function frostOf(photo: string, width: number, height: number, mode: Mode, alpha: number, dim: boolean): string {
  const place = restClock(height);
  const box = plateBox(figureSize(place.height) * CLOCK_EMS, place.height, place.top, width);
  const colour = mode === "light" ? LOCK_CLOCK.solid.milk : LOCK_CLOCK.solid.black;
  return frostMarkup({ photo, screen: { width, height }, box, dim: dim ? PHOTO_NIGHT_DIM : 0, tint: { colour, alpha } });
}

/** The glass for this screen, drawn again once its colours are read. */
export function useScreenGlass(colours: ClockColours | null, width: number, height: number, mode: Mode): ScreenGlass | null {
  useSyncExternalStore(colours?.subscribe ?? NEVER, colours?.getVersion ?? ZERO);
  return colours && width > 0 ? colours.for(width, height, mode) : null;
}

const NEVER = (): (() => void) => () => {};
const ZERO = (): number => 0;
