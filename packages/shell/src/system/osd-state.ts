/**
 * The on-screen display's state and lifetime, apart from how it is drawn: a
 * volume or brightness key shows it, more presses while it is up update it,
 * and it goes away a moment after the last one.
 */

import { SPACE } from "@dashios/ui";
import { useSyncExternalStore } from "react";

export type OsdState =
  | { kind: "volume"; level: number; muted: boolean }
  | { kind: "brightness"; level: number }
  | { kind: "mic"; muted: boolean }
  /** A charger was plugged in: charging (`true`) or holding its charge (`"plugged"`). */
  | { kind: "power"; percent: number; charge: true | "plugged" }
  /** The laptop's mode key (Fn F5) or the firmware changed the power mode (laptop/). */
  | { kind: "mode"; mode: "low-power" | "balanced" | "performance"; label: string }
  /** The trackpad's key turned it off or on. */
  | { kind: "trackpad"; on: boolean }
  /** The keyboard light's key: its level of `max`. */
  | { kind: "keyboard-light"; level: number; max: number };

/** The HUD's measures, in px. */
export const OSD = {
  /** The rounded square. */
  size: 200,
  /** Room around it for the shadow. */
  margin: SPACE.xl,
  /** Level bar segments: one per key step. */
  segments: 16,
  /** It stays this long after the last change. */
  hideMs: 1500,
} as const;

/** How many of the bar's segments are lit for a level of 0 to 1. */
export function filledSegments(level: number): number {
  if (!Number.isFinite(level)) return 0;
  return Math.round(Math.min(Math.max(level, 0), 1) * OSD.segments);
}

/** The bar's lit segments for what the HUD shows; muted is empty. */
export function litSegments(state: OsdState): number {
  switch (state.kind) {
    case "volume":
      return state.muted ? 0 : filledSegments(state.level);
    case "brightness":
      return filledSegments(state.level);
    case "keyboard-light":
      return state.max > 0 ? filledSegments(state.level / state.max) : 0;
    case "mode":
    case "trackpad":
    case "mic":
    case "power":
      return 0;
  }
}

export class OsdStore {
  private state: OsdState = { kind: "volume", level: 0, muted: false };
  private readonly listeners = new Set<() => void>();

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): OsdState => this.state;

  set(state: OsdState): void {
    this.state = state;
    for (const listener of this.listeners) listener();
  }
}

export function useOsd(store: OsdStore): OsdState {
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}

/**
 * Opens the HUD's surface on `output` (none: the compositor's choice) and
 * shows `store` in it; returns what closes it. `onClosed` is called if the
 * surface goes away by itself.
 */
export type OpenOsd = (store: OsdStore, onClosed: () => void, output?: string) => () => void;

/**
 * The one HUD: opened on the first change, reused until it times out. It
 * shows on the screen it is told, else where the person is (`where`): a key
 * pressed on the other screen moves it there.
 */
export class OsdController {
  private readonly store = new OsdStore();
  private close: (() => void) | null = null;
  /** The screen it is on. */
  private output: string | undefined;
  /** Which opened surface is current: a late close from an old one is not news. */
  private generation = 0;
  /** Which show is newest: a late answer to where the person was is not news. */
  private asked = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly open: OpenOsd,
    private readonly hideMs: number = OSD.hideMs,
    private readonly where?: () => Promise<string | undefined>,
  ) {}

  /** Whether the HUD is on screen. */
  get visible(): boolean {
    return this.close !== null;
  }

  show(state: OsdState, output?: string): void {
    this.store.set(state);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.hide(), this.hideMs);
    const asked = ++this.asked;
    if (output !== undefined || !this.where) return this.place(output);
    void this.where()
      .catch(() => undefined)
      .then((found) => {
        if (asked === this.asked) this.place(found);
      });
  }

  hide(): void {
    clearTimeout(this.timer);
    this.asked++;
    this.closeSurface();
  }

  /** On `output`: the surface it has, or a new one there. */
  private place(output: string | undefined): void {
    if (this.close && (output === undefined || output === this.output)) return;
    this.closeSurface();
    const generation = ++this.generation;
    this.output = output;
    this.close = this.open(
      this.store,
      () => {
        if (generation !== this.generation) return;
        this.close = null;
        clearTimeout(this.timer);
      },
      output,
    );
  }

  private closeSurface(): void {
    const close = this.close;
    this.close = null;
    this.generation++;
    close?.();
  }
}
