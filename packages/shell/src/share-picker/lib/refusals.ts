/**
 * When the person has said no, an app that keeps asking is refused without a
 * picker (decisions.md D1650). The portal does not say which app asks, so
 * the rule looks only at when:
 *
 *   - A request right after a no is the app's, not the person's: refused, and
 *     so is each one after it until the app pauses.
 *   - Several noes in a short while: refused for a while, however slowly it asks.
 *
 * A choice starts afresh. Pure but for the clock, which tests pass in.
 */

/** A request this soon after a no, or after one refused for it, is an app repeating itself. */
export const REPEAT_MS = 1500;
/** This many noes within `NOES_WITHIN_MS` refuse every request for `REST_MS`. */
export const NOES = 3;
export const NOES_WITHIN_MS = 60_000;
export const REST_MS = 60_000;

export class Refusals {
  /** When the person said no, newest last; only those that still count. */
  private noes: number[] = [];
  private repeatsUntil = 0;
  private restsUntil = 0;

  constructor(private readonly now: () => number = () => performance.now()) {}

  /** Whether a request now is refused without asking the person. */
  refuses(): boolean {
    const now = this.now();
    if (now < this.restsUntil) return true;
    if (now >= this.repeatsUntil) return false;
    this.repeatsUntil = now + REPEAT_MS;
    return true;
  }

  /** The person answered the picker: they chose something, or said no. */
  answered(chose: boolean): void {
    const now = this.now();
    if (chose) {
      this.noes = [];
      this.repeatsUntil = 0;
      return;
    }
    this.repeatsUntil = now + REPEAT_MS;
    this.noes = [...this.noes.filter((at) => now - at < NOES_WITHIN_MS), now];
    if (this.noes.length < NOES) return;
    this.noes = [];
    this.restsUntil = now + REST_MS;
    console.warn("dashi-shell: an app keeps asking to share the screen; its requests are refused for a minute");
  }
}
