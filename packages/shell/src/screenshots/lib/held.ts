/**
 * The screen held still for a capture (IPC `freeze`, docs/compositor-ipc.md):
 * the shell asks, selects over the still, takes what it chose from it
 * (`capture {frozen}`), and lets go (`thaw`). The compositor lets go by
 * itself too (`thawed`): on its timeout, the lock, or a change of screens.
 */

import type { Compositor } from "../../compositor/index.ts";
import type { Area } from "./geometry.ts";

/** The shell's own surfaces that are never in a capture: the capture card. */
export const CARD_NAMESPACE = "dashi.capture-card";
/** ⇧❖5's toolbar, which is never in its own capture either. */
export const TOOLBAR_NAMESPACE = "dashi.capture-toolbar";

/** How long a hold lasts at most: a selection left alone ends, and the screen comes back. */
export const HOLD_MS = 120_000;

export interface HeldWindow {
  id: number;
  frame: Area;
  /** The area its picture with the shadow covers. */
  shadow: Area;
}

export interface Hold {
  id: number;
  screens: Array<{ name: string; frame: Area; scale: number }>;
  /** Top first. */
  windows: HeldWindow[];
  bytes: number;
}

/** The hold the shell has now: the compositor keeps one at a time, and a new one would end it. */
let current: Hold | null = null;

/** The screen held now (⇧❖4's selection), if any: ⇧❖3 meanwhile takes from it instead of ending it. */
export const heldNow = (): Hold | null => current;

/** Hold every screen still (less `without`); null when the compositor can't (then the capture is of the live screen). */
export async function holdScreen(
  compositor: Pick<Compositor, "freeze">,
  without: readonly string[] = [CARD_NAMESPACE, TOOLBAR_NAMESPACE],
): Promise<Hold | null> {
  try {
    const held = await compositor.freeze({ without: [...without], timeoutMs: HOLD_MS });
    current = { id: held.id, screens: held.screens, windows: held.windows, bytes: held.bytes };
    const megabytes = (held.bytes / 1_000_000).toFixed(1);
    const count = (n: number, one: string): string => `${n} ${one}${n === 1 ? "" : "s"}`;
    console.log(`dashi-shell: screen held: ${count(held.screens.length, "screen")}, ${count(held.windows.length, "window")}, ${megabytes} MB`);
    return current;
  } catch (error) {
    console.error("dashi-shell: the screen could not be held; capturing it live:", error);
    return null;
  }
}

/** Let go of `hold` (nothing when there is none, or it has ended). */
export function letGo(compositor: Pick<Compositor, "thaw">, hold: Hold | null): void {
  if (!hold) return;
  forgetHold(hold.id);
  void compositor.thaw({ id: hold.id }).catch(() => {});
}

/** The compositor ended hold `id` by itself (`thawed`). */
export function forgetHold(id: number): void {
  if (current?.id === id) current = null;
}
