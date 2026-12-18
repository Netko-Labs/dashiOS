/**
 * What the taskbar shows and what a click on it does, as pure functions of the Dock's layout (layout.ts), like the
 * Dock's own (apps.ts `clickAction`). Icons only, never titles (design.html AN-5, the owner on 30 Nov): one key per
 * app, whatever its windows, the apps kept in the Dock first, in their order, then the rest in the order they first
 * appeared; its marks say how many windows it has (up to three).
 */

import type { Toplevel } from "@mirinjs/metal";
import { canLaunch } from "../../apps.ts";
import type { DockEntry, DockLayout } from "../layout.ts";

export interface TaskbarKey {
  /** Stable while the app stays: React's key. */
  key: string;
  entry: DockEntry;
}

/** The marks a key shows: one per window, three at most. */
export const MAX_MARKS = 3;

export function taskbarKeys(layout: Pick<DockLayout, "pinned" | "running">): TaskbarKey[] {
  return [...layout.pinned, ...layout.running].map((entry) => ({ key: `app:${entry.key}`, entry }));
}

/** The center of each kept app's key, in `order`, from where the keys were laid out; null when one has not been measured. */
export function taskbarCenters(order: readonly string[], laid: ReadonlyMap<string, { x: number; width: number }>): number[] | null {
  const centers: number[] = [];
  for (const key of order) {
    const box = laid.get(`app:${key}`);
    if (!box) return null;
    centers.push(box.x + box.width / 2);
  }
  return centers;
}

export type TaskbarAction =
  | { kind: "launch" }
  /** Bring the window forward; a minimized one is restored by this. */
  | { kind: "activate"; window: number }
  | { kind: "minimize"; window: number }
  | { kind: "none" };

/** The window after `window` among `windows`, round to the first. */
const nextOf = (windows: readonly Toplevel[], window: Toplevel): Toplevel | undefined =>
  windows[(windows.findIndex((each) => each.id === window.id) + 1) % windows.length];

/**
 * Windows' rule for an app's key: with no window it starts the app; a click on the key of the window in front
 * minimizes it when it is the app's only one and brings the app's next one forward when it has more; any other
 * click brings the app's last window forward (a minimized one is restored).
 */
export function taskbarClick(entry: Pick<DockEntry, "app" | "windows">): TaskbarAction {
  const { windows } = entry;
  if (windows.length === 0) return canLaunch(entry.app) ? { kind: "launch" } : { kind: "none" };
  const front = windows.find((window) => window.activated && !window.minimized);
  if (front) {
    const next = windows.length > 1 ? nextOf(windows, front) : undefined;
    return next ? { kind: "activate", window: next.id } : { kind: "minimize", window: front.id };
  }
  const shown = windows.filter((window) => !window.minimized);
  const target = shown.at(-1) ?? windows.at(-1);
  return target ? { kind: "activate", window: target.id } : { kind: "none" };
}
