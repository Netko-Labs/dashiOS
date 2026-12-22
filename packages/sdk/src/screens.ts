/**
 * The screens' modes on the applets channel (protocol 7, docs/applets.md
 * "Version 7: the screens"): an applet with `hardware.displays` hears each
 * screen's connector, size in pixels, refresh and scale, so it can say what a
 * monitor runs at ("5120 × 2880 · 75 Hz") without asking the compositor
 * itself. The connector is the one dashi-hardware's `Displays()` names.
 *
 *   shell → applet  {"type":"screens","screens":[{"output":"DP-2","width":5120,"height":2880,
 *                    "refreshHz":74.97,"scale":2,"builtIn":false}]}
 *
 * The shell sends it right after its welcome and again whenever the screens
 * change (a monitor plugged in, a mode or scale changed).
 */

import { bool, type Infer, lenientList, maybe, num, obj, str } from "@dashios/schema";

/** The protocol that brings it. */
export const SCREENS_PROTOCOL = 7;

const ScreenModeShape = obj(
  {
    /** The connector ("DP-2", "eDP-1"). */
    output: str({ min: 1, max: 64 }),
    width: num({ min: 1 }),
    height: num({ min: 1 }),
    /** Hertz, to two places (74.97). */
    refreshHz: num({ min: 0 }),
    scale: num({ min: 0 }),
    /** The laptop's own panel. */
    builtIn: bool(),
  },
  { strict: false },
);

const ScreensShape = obj({ screens: lenientList(ScreenModeShape, { max: 16 }) }, { strict: false });

/** One screen's mode as the shell says it. */
export type ScreenMode = Infer<typeof ScreenModeShape>;

/** The shell's message (the applet's side); null for anything it can't read. */
export function parseScreens(fields: Record<string, unknown>): ScreenMode[] | null {
  return maybe(ScreensShape, fields)?.screens ?? null;
}

/** The refresh as people say it: whole hertz (74.97 → 75). */
export const wholeHertz = (mode: Pick<ScreenMode, "refreshHz">): number => Math.round(mode.refreshHz);

/** The screens as the shell last said them, and who listens: an `AppletsClient`'s `screenModes`. */
export class ScreenModes {
  private modes: ScreenMode[] | null = null;
  private readonly listeners = new Set<(modes: ScreenMode[] | null) => void>();

  /** Null while not connected, on an older Dashi, or without `hardware.displays`. */
  get current(): ScreenMode[] | null {
    return this.modes;
  }

  /** Hear them change (and go null when the shell is gone); returns what stops it. */
  subscribe(listener: (modes: ScreenMode[] | null) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** The client's side: what the shell said, or null. */
  set(modes: ScreenMode[] | null): void {
    if (JSON.stringify(modes) === JSON.stringify(this.modes)) return;
    this.modes = modes;
    for (const listener of [...this.listeners]) listener(modes);
  }
}
