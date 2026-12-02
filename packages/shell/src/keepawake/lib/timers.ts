/**
 * Keep Awake's three timers (controller.ts): the look at a time it waits for
 * (on the wall clock, at least every minute, so a time that passed while the
 * computer slept is seen as soon as it wakes), the guards' tick while the lid
 * is shut with nobody to see, and the short wait between letting go of its
 * locks and asking logind to sleep.
 */

/** While shut with nobody to see, the guards look this often (the heat's two minutes are counted between looks). */
export const GUARD_TICK_MS = 15_000;
/** A time it waits for is looked at again at least this often. */
export const END_LOOK_MS = 60_000;
/** After letting go of its locks, this long before asking logind to sleep, so logind has seen them go. */
export const SLEEP_AFTER_RELEASE_MS = 500;

export class KeepAwakeTimers {
  private end: ReturnType<typeof setTimeout> | null = null;
  private tick: ReturnType<typeof setInterval> | null = null;
  private sleep: ReturnType<typeof setTimeout> | null = null;

  /** Look at `at` (ms since the epoch) when it comes, or in a minute, whichever is sooner; null: nothing to wait for. */
  lookAt(at: number | null, look: () => void): void {
    if (this.end) clearTimeout(this.end);
    this.end = null;
    if (at === null) return;
    this.end = setTimeout(
      () => {
        this.end = null;
        look();
      },
      Math.max(0, Math.min(at - Date.now(), END_LOOK_MS)),
    );
  }

  /** Tick every 15 s while `ticking`. */
  tickWhile(ticking: boolean, look: () => void): void {
    if (ticking && !this.tick) this.tick = setInterval(look, GUARD_TICK_MS);
    if (!ticking && this.tick) {
      clearInterval(this.tick);
      this.tick = null;
    }
  }

  /** `run` in a moment (after the locks went); a newer ask, or `cancelSleep`, replaces it. */
  sleepSoon(run: () => void): void {
    this.cancelSleep();
    this.sleep = setTimeout(() => {
      this.sleep = null;
      run();
    }, SLEEP_AFTER_RELEASE_MS);
  }

  cancelSleep(): void {
    if (this.sleep) clearTimeout(this.sleep);
    this.sleep = null;
  }

  /** Every timer but a sleep on its way. */
  stop(): void {
    this.lookAt(null, () => {});
    this.tickWhile(false, () => {});
  }
}
