/**
 * How many updates wait, as the Store's key in the Dock and on the taskbar says it (design.html DK-3: the Store's
 * "3" in the Mochi frames; decisions.md D1032): each app update one and the system's update one, as the daily look's
 * notice counts them ("3 app updates and a system update"). The look (update-check.ts) sets it from what it found,
 * and at start from what it last found; it looks again, quietly, when the Store's last window closes, so the count is
 * still true after the person updated there. The Dock files it as the shell's own word for the Store (dock/badges.ts).
 */

import type { Toplevel } from "@mirinjs/metal";

/** The Store's app id: its key in the Dock and its windows' app id. */
export const SOFTWARE_ID = "dev.dashi.software";

/** The count on the Store's key: every app update, and the system's as one. */
export const waitingCount = (apps: number, system: number): number => Math.max(0, apps) + (system > 0 ? 1 : 0);

export class UpdatesWaiting {
  private count = 0;
  private readonly listeners = new Set<() => void>();

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): number => this.count;

  /** What a look found: `apps` app updates and `system` system packages. */
  set(apps: number, system: number): void {
    const next = waitingCount(apps, system);
    if (next === this.count) return;
    this.count = next;
    for (const listener of this.listeners) listener();
  }
}

/** The windows, as much of the store as this watch reads. */
export interface WindowList {
  getSnapshot(): readonly Pick<Toplevel, "appId">[];
  subscribe(listener: () => void): () => void;
}

/** Runs `then` each time the Store's last window closes (it was open, and now none is); returns the stop. */
export function whenStoreCloses(windows: WindowList, then: () => void): () => void {
  const open = (): boolean => windows.getSnapshot().some((window) => window.appId === SOFTWARE_ID);
  let was = open();
  return windows.subscribe(() => {
    const now = open();
    if (was && !now) then();
    was = now;
  });
}
