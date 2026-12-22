/**
 * An agent's sign on screen: its words, its row in the launcher's Open now, the menu bar's mark and its red dot
 * (decisions.md D1223). A call changes them as it starts ("Taking a screenshot", and the row itself when the agent
 * was quiet), and the shell takes a moment to draw the change and to end the motion it starts: the launcher's list
 * eases to its new height in `MOTION.quick` (launcher/resident.tsx). A picture of the screen taken in that moment
 * showed the list's foot cutting its last row, a frame the person never lingers on. So a picture of the screen waits
 * until the sign has stood unchanged that long (`drawn`). The clock and the timers are handed in, so a test never
 * waits.
 */

import { MOTION } from "@dashios/ui";
import { realTimers, type Timers } from "../../../shared/time/index.ts";

/** The few frames the shell's hosts take to draw a change (React's commit, the host's patch, a frame, the compositor's). */
const SIGN_DRAWS_MS = 80;
/** How long a changed sign takes to be drawn and to settle: the motion it starts, and the frames that draw it. */
export const SIGN_SETTLES_MS = MOTION.quick + SIGN_DRAWS_MS;

/** What of an agent's info its sign shows: whether it is in sight, its words, a call waiting, what it watches. */
export function signOf(info: { quiet?: boolean; status: string; waiting?: boolean; watching?: string | null }): string {
  return JSON.stringify([info.quiet === true, info.status, info.waiting === true, info.watching ?? null]);
}

export class SessionSign {
  private shown: string | null = null;
  private since = 0;
  private readonly now: () => number;
  private readonly timers: Timers;

  constructor(clock: { now?(): number; timers?: Timers } = {}) {
    this.now = clock.now ?? Date.now;
    this.timers = clock.timers ?? realTimers;
  }

  /** The session published its sign (`signOf` its info): a change starts the wait anew. */
  saw(sign: string): void {
    if (sign === this.shown) return;
    this.shown = sign;
    this.since = this.now();
  }

  /** Resolves once `sign` (what the sign shows now) has stood `SIGN_SETTLES_MS`: at once when it has. */
  drawn(sign: string): Promise<void> {
    this.saw(sign);
    const left = this.since + SIGN_SETTLES_MS - this.now();
    if (left <= 0) return Promise.resolve();
    return new Promise((resolve) => {
      this.timers.set(resolve, left);
    });
  }
}
