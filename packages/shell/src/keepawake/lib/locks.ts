/**
 * Keep Awake's logind locks (shared/logind/inhibit.ts takes them): while on,
 * a block on `idle:sleep` ("Keep Awake"); with the lid option too, a block on
 * `handle-lid-switch`, which leaves the lid to Dashi. Each is wanted or not;
 * taking one is a round trip to logind, so a lock that comes back after it
 * stopped being wanted is let go at once, and one asked for twice is taken
 * once. A lock logind refuses (polkit, no logind) is remembered as refused
 * until it is wanted again.
 */

import type { HeldLock, InhibitRequest, TakeLock } from "../../shared/logind/index.ts";

export const SLEEP_LOCK: InhibitRequest = { what: "idle:sleep", who: "Dashi", why: "Keep Awake", mode: "block" };
export const LID_LOCK: InhibitRequest = { what: "handle-lid-switch", who: "Dashi", why: "Keep Awake: working with the lid closed", mode: "block" };

export class WantedLock {
  private held: HeldLock | null = null;
  private wanted = false;
  private taking = false;
  /** logind refused it the last time it was wanted. */
  refused = false;

  constructor(
    private readonly request: InhibitRequest,
    private readonly take: TakeLock,
    /** Told when it is taken, refused or let go. */
    private readonly changed: () => void,
  ) {}

  get holding(): boolean {
    return this.held !== null;
  }

  /** Want it or not; taking happens in the background. A refused lock is asked for again only once it was let go of. */
  want(wanted: boolean): void {
    this.wanted = wanted;
    if (!wanted) {
      this.refused = false;
      const held = this.held;
      this.held = null;
      if (held) {
        held.release();
        this.changed();
      }
      return;
    }
    if (this.held || this.taking || this.refused) return;
    this.taking = true;
    void this.take(this.request).then(
      (lock) => {
        this.taking = false;
        if (!this.wanted) return lock.release();
        this.held = lock;
        this.changed();
      },
      (error: unknown) => {
        this.taking = false;
        if (!this.wanted) return;
        this.refused = true;
        console.error(`dashi-shell: keep awake: logind refused ${this.request.what}:`, error instanceof Error ? error.message : String(error));
        this.changed();
      },
    );
  }
}
