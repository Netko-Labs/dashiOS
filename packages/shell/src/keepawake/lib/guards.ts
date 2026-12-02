/**
 * The three guards that let a laptop in a bag sleep (the design's guards.png;
 * none asks, each says one line once, notices.ts):
 *
 *  - low battery: 10 % on battery, the lid open or shut;
 *  - heat: the lid shut, no monitor, the processor past its hot mark
 *    (thermal.ts) for two minutes;
 *  - a time limit: the lid shut, no monitor, on battery, for the limit
 *    Settings chose (1, 2 or 4 hours, or none; on a charger there is none).
 *
 * Pure: the controller (controller.ts) gives the machine as it is now and
 * the time, and is told which guard fired. It keeps when the heat and the
 * shut-on-battery stretches began; a stretch that breaks starts again.
 */

import type { GuardKind } from "../types.ts";
import type { Heat } from "./thermal.ts";

/** At this charge or less, on battery, Keep Awake lets go (the system's own low mark). */
export const LOW_BATTERY_PERCENT = 10;
/** Hot for this long with the lid shut, and it sleeps to cool down. */
export const HOT_FOR_MS = 120_000;

export interface GuardInput {
  /** Keep Awake is on: no guard watches while it is off. */
  on: boolean;
  /** The battery's charge and whether it is draining; null without a battery. */
  battery: { percent: number; discharging: boolean } | null;
  /** The lid is shut and no monitor is attached: nobody can see the screen. */
  shutAlone: boolean;
  /** The processor's heat, read only while `shutAlone`. */
  heat: Heat | null;
  /** The time limit shut on battery, ms; null: none. */
  limitMs: number | null;
}

export class GuardWatch {
  private hotSince: number | null = null;
  private shutSince: number | null = null;

  /** The guard that fires now, if any; it is the caller's to act on once. */
  check(input: GuardInput, now: number): GuardKind | null {
    if (!input.on) {
      this.reset();
      return null;
    }
    const draining = input.battery?.discharging === true;
    if (draining && (input.battery?.percent ?? 100) <= LOW_BATTERY_PERCENT) return "battery";
    const hot = input.shutAlone && input.heat !== null && input.heat.temp >= input.heat.hot;
    this.hotSince = hot ? (this.hotSince ?? now) : null;
    if (this.hotSince !== null && now - this.hotSince >= HOT_FOR_MS) return "heat";
    const counting = input.shutAlone && draining && input.limitMs !== null;
    this.shutSince = counting ? (this.shutSince ?? now) : null;
    if (this.shutSince !== null && input.limitMs !== null && now - this.shutSince >= input.limitMs) return "limit";
    return null;
  }

  /** How long until the time limit fires, if it is counting; for the next look. */
  limitLeft(limitMs: number | null, now: number): number | null {
    return this.shutSince === null || limitMs === null ? null : Math.max(0, this.shutSince + limitMs - now);
  }

  reset(): void {
    this.hotSince = null;
    this.shutSince = null;
  }
}
