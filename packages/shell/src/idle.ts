/**
 * What the shell does when the user has been away: blank the screens after
 * `idle.blankAfterSeconds` (settings/settings.ts) and bring them back on the next
 * input. dashi-comp keeps the clock (real input only; an inhibiting video
 * or presentation holds it back) and tells us over IPC; blanking is its
 * `power` method. Sleeping after `idle.sleepAfterSeconds` is a second
 * threshold whose action is the shell's (`onSleep`, power/).
 *
 * While an app holds the screen awake (inhibit/: a video through the portal
 * or org.freedesktop.ScreenSaver, and Keep Awake), the thresholds pass without
 * blanking or sleeping. When the holds go, each threshold that passed is
 * counted again from then: a film that ends leaves the screen on for the full
 * wait.
 *
 * A shell that starts (a reload, a crash, the session restarting it) acts on
 * no threshold before its holds are wired (`holdWith`), and never on idle time
 * counted before it started: the compositor's clock outlives the shell, and
 * a threshold it reports sooner than its own length after the start is
 * counted again from the start (decisions.md D1491).
 *
 * Keep Awake with the lid shut and no monitor holds the screens dark
 * (`holdDark`): input doesn't light them until it lets go (the lid opens).
 *
 * A TV's remote has a button that turns the screen off now (`darken`); the next input brings it back, as after a wait.
 *
 * Tolerant of an older compositor: if `power` or `idle` is unknown, say so
 * once and carry on.
 */

import type { Compositor, CompositorEvent } from "./compositor/index.ts";

/** What apps hold (inhibit/store.ts): the screens may not blank; the computer may not sleep. */
export interface IdleHolds {
  screen(): boolean;
  sleep(): boolean;
}

/** The compositor client's side that the policy uses (and a test fakes). */
export interface IdleHost {
  idle: Compositor["idle"];
  power: Compositor["power"];
  on(listener: (event: CompositorEvent) => void): () => void;
}

/** The pause after which input lights screens that were turned off by hand (the press that did it is over by then). */
const DARK_RETURN_SECONDS = 1;
/** The button that turns the screen off also lights a dark one, as any input does: the same press doesn't turn it off again. */
const SAME_PRESS_MS = 700;

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export class IdlePolicy {
  private seconds = 0;
  private sleepSeconds = 0;
  private blanked = false;
  /** When input last lit dark screens. */
  private litAt = 0;
  /** Keep Awake holds the screens dark: the lid is shut with nobody to see them. */
  private heldDark = false;
  private readonly stopListening: () => void;
  private readonly warned = new Set<string>();
  /** Told when the screens go off and come back, for what should not run behind a blank screen (a video wallpaper). */
  onBlanked: ((blanked: boolean) => void) | null = null;
  /** Told when the person has been away for the sleep threshold; the shell puts the computer to sleep (power/). */
  onSleep: (() => void) | null = null;
  /** A press on dark screens only wakes them: the compositor gives it to nothing (a TV, where it would choose unseen; D1727). */
  wakeOnly = false;
  /** Told on the person's first input after a pause (`watchReturn`): the lock reaches to sign in (LK-4). */
  onActive: (() => void) | null = null;
  /** While set, a pause this long (seconds) is one too, so the next input says the person is back (the lock's). */
  private returnSeconds = 0;
  private holds: IdleHolds = { screen: () => false, sleep: () => false };
  /** Whether `holdWith` has said what holds; until then a threshold waits in `early`. */
  private wired = false;
  private readonly early = new Set<number>();
  /** When this shell started: idle time from before it is not its to act on. */
  private readonly startedAt = Date.now();
  /** Thresholds that passed while held, and the timers that count them again after the holds went. */
  private readonly passed = new Set<number>();
  private readonly again = new Set<ReturnType<typeof setTimeout>>();
  /** Thresholds reported sooner than this shell could have seen them, counted again from its start. */
  private readonly owed = new Set<ReturnType<typeof setTimeout>>();

  constructor(private readonly host: IdleHost) {
    this.stopListening = host.on((event) => this.hear(event));
  }

  /**
   * The shell before this one may have left the screens dark (it was reloaded, or it fell), and nothing says so:
   * the compositor's `lit` is whether a screen is on the desktop, not whether it has power. So a starting shell
   * lights them whatever it is told, which also ends a dark TV's swallowed presses (D1727).
   */
  async lightAtStart(): Promise<void> {
    try {
      await this.host.power({ on: true });
    } catch (error) {
      console.error(`dashi-shell: power: ${messageOf(error)}`);
    }
  }

  /** Blank after this many idle seconds; 0 never. Safe to call again with a new value. */
  async blankAfter(seconds: number): Promise<void> {
    if (seconds === this.seconds) return;
    this.seconds = seconds;
    // Thresholds are replaced, and a blank screen shouldn't wait on a new one.
    if (this.blanked && !this.heldDark) await this.power(true);
    await this.register();
  }

  /** Sleep after this many idle seconds; 0 never. Safe to call again with a new value. */
  async sleepAfter(seconds: number): Promise<void> {
    if (seconds === this.sleepSeconds) return;
    this.sleepSeconds = seconds;
    await this.register();
  }

  /** While the lock is up, a short pause counts too, so the pointer moving after it reaches (LK-4); 0 stops. */
  async watchReturn(seconds: number): Promise<void> {
    if (seconds === this.returnSeconds) return;
    this.returnSeconds = seconds;
    await this.register();
  }

  /** The compositor replaces its thresholds as a set, so they are sent together. */
  private async register(): Promise<void> {
    const timeouts = [...new Set([this.seconds, this.sleepSeconds, this.returnSeconds].filter((seconds) => seconds > 0))];
    try {
      await this.host.idle({ timeouts });
    } catch (error) {
      this.complain("idle", error);
    }
  }

  stop(): void {
    this.stopListening();
    this.forgetPassed();
  }

  /** Every screen dark and kept so (input doesn't light them), or let go and lit again. */
  async holdDark(dark: boolean): Promise<void> {
    if (dark === this.heldDark) return;
    this.heldDark = dark;
    if (dark && this.blanked) return;
    await this.power(!dark);
  }

  /** Every screen off until the next input. The compositor only tells of input after a pause, so the shortest one is asked for. */
  async darken(): Promise<void> {
    if (this.blanked || Date.now() - this.litAt < SAME_PRESS_MS) return;
    await this.watchReturn(this.returnSeconds || DARK_RETURN_SECONDS);
    await this.power(false);
  }

  /** What apps hold; asked each time a threshold passes. Thresholds reported before this are looked at now. */
  holdWith(holds: IdleHolds): void {
    this.holds = holds;
    if (this.wired) return;
    this.wired = true;
    const early = [...this.early];
    this.early.clear();
    for (const seconds of early) this.reached(seconds);
  }

  /** The holds changed: thresholds that passed while held are counted again from now, once nothing holds them. */
  holdsChanged(): void {
    if (this.passed.size === 0 || this.again.size > 0) return;
    if (this.holds.screen()) return;
    for (const seconds of this.passed) {
      const timer = setTimeout(() => {
        this.again.delete(timer);
        this.passed.delete(seconds);
        this.reached(seconds);
      }, seconds * 1000);
      this.again.add(timer);
    }
  }

  private forgetPassed(): void {
    for (const timer of [...this.again, ...this.owed]) clearTimeout(timer);
    this.again.clear();
    this.owed.clear();
    this.passed.clear();
    this.early.clear();
  }

  /** A threshold reported before this shell had been up that long: counted again from the start, as if just started. */
  private owe(seconds: number, ms: number): void {
    console.error(`dashi-shell: idle: ${seconds} s away, counted from before this shell started; waiting from its start`);
    const timer = setTimeout(() => {
      this.owed.delete(timer);
      this.reached(seconds);
    }, ms);
    this.owed.add(timer);
  }

  private hear(event: CompositorEvent): void {
    if (event.event === "idle") {
      this.reached(event.seconds);
    } else if (event.event === "active") {
      this.forgetPassed();
      // Keep Awake's dark screens stay dark (the lid is shut); the lock still hears that someone is there.
      if (this.blanked && !this.heldDark) {
        this.litAt = Date.now();
        void this.power(true);
      }
      this.onActive?.();
    }
  }

  private reached(seconds: number): void {
    if (!this.wired) {
      this.early.add(seconds);
      return;
    }
    const blank = seconds === this.seconds && seconds > 0;
    const sleep = seconds === this.sleepSeconds && seconds > 0;
    if (!blank && !sleep) return;
    if ((blank && this.holds.screen()) || (sleep && (this.holds.screen() || this.holds.sleep()))) {
      // Said once a stretch: why the screens stayed on (Keep Awake, or an app such as a video).
      if (!this.passed.has(seconds)) console.error(`dashi-shell: idle: ${seconds} s away, but something keeps the computer awake`);
      this.passed.add(seconds);
      return;
    }
    const owed = seconds * 1000 - (Date.now() - this.startedAt);
    if (owed > 0) return this.owe(seconds, owed);
    if (blank && !this.blanked) void this.power(false);
    if (sleep) this.onSleep?.();
  }

  /** Screens off or on. A compositor without `power` leaves them alone. */
  private async power(on: boolean): Promise<void> {
    this.blanked = !on;
    this.onBlanked?.(!on);
    try {
      await this.host.power(on || !this.wakeOnly ? { on } : { on, swallow: true });
    } catch (error) {
      // The screens didn't go off, whatever the reason.
      if (!on) {
        this.blanked = false;
        this.onBlanked?.(false);
      }
      this.complain("power", error);
    }
  }

  private complain(method: string, error: unknown): void {
    if (this.warned.has(method)) return;
    this.warned.add(method);
    console.error(`dashi-shell: dashi-comp's ${method} failed:`, messageOf(error));
  }
}
