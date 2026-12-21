/**
 * The lock's one state, shared by every screen's host (LK-3, LK-4; decisions.md D988): at rest, or reaching to
 * sign in on one screen. A key, a click, the pointer moving or the lid opening reaches; the sign-in comes on the
 * screen that was reached from, and every other screen frosts and shows the ink clock. Esc, or `idleMs` with
 * nothing typed, goes back to rest. Each host animates its own motion from `since`. Its clock is passed in, so
 * the rules are tested without waiting.
 */

import { LOCK_SCREEN } from "@dashios/ui";

export type Phase = "rest" | "reach";

export interface SceneState {
  phase: Phase;
  /** The screen (its host's key) the sign-in shows on; null at rest. */
  at: string | null;
  /** When the phase last changed (ms); never (−∞) before the first reach. */
  since: number;
}

export interface SceneClock {
  now(): number;
  after(ms: number, run: () => void): () => void;
}

const REAL: SceneClock = {
  now: () => Date.now(),
  after: (ms, run) => {
    const timer = setTimeout(run, ms);
    return () => clearTimeout(timer);
  },
};

export class LockScene {
  private readonly listeners = new Set<() => void>();
  private stopIdle: (() => void) | null = null;
  private held = false;

  /** At rest from the start: no motion back from anywhere (`since` is never). */
  private state: SceneState = { phase: "rest", at: null, since: Number.NEGATIVE_INFINITY };

  constructor(private readonly clock: SceneClock = REAL) {}

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getSnapshot = (): SceneState => this.state;

  /** Reach from `host`'s screen: the sign-in shows there, and moves to another screen the person types on. */
  reach(host: string): void {
    if (this.state.phase === "rest") this.set({ phase: "reach", at: host, since: this.clock.now() });
    else if (this.state.at !== host) this.set({ ...this.state, at: host });
    this.touch();
  }

  /** Back to rest (Esc, the wait, an unlock that went through). */
  rest(): void {
    this.stopIdle?.();
    this.stopIdle = null;
    if (this.state.phase === "rest") return;
    this.set({ phase: "rest", at: null, since: this.clock.now() });
  }

  /** Something was typed or pressed while reaching: the wait for nothing starts again. */
  touch(): void {
    this.stopIdle?.();
    this.stopIdle = null;
    if (this.state.phase !== "reach" || this.held) return;
    this.stopIdle = this.clock.after(LOCK_SCREEN.motion.idleMs, () => this.rest());
  }

  /** While a password is being checked nothing goes back to rest. */
  hold(held: boolean): void {
    this.held = held;
    this.touch();
  }

  private set(state: SceneState): void {
    this.state = state;
    for (const listener of [...this.listeners]) listener();
  }
}
