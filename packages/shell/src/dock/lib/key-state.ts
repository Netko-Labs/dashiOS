/**
 * What a Dock or taskbar key says, with no light behind it (design.html AN-2, AN-3; decisions.md D1390): its state
 * from its windows and what the Dock knows (in front, asking, every window minimized), the mark under it (the Dock's
 * dot, the taskbar's dashes: long for the window in front, pink for one that asks), and whether its icon is lit
 * (Hotaru, IC-5). Pure.
 */

import type { DockItem } from "../../apps.ts";

/** A key's state, as its mark reads it. */
export interface KeyState {
  /** Its window is the one in front. */
  front: boolean;
  /** A window of it asks for attention (until the window is seen). */
  attention: boolean;
  /** Every window of it is minimized. */
  minimized: boolean;
}

export const AT_REST: KeyState = { front: false, attention: false, minimized: false };

/** Where the key is: a tile in the Dock, or a key on the taskbar. */
export type KeyPlace = "dock" | "bar";

/** A key's state from its windows, and whether one of them asks. */
export function keyState(item: Pick<DockItem, "windows">, attention: boolean): KeyState {
  const shown = item.windows.filter((window) => !window.minimized);
  return { front: shown.some((window) => window.activated), attention, minimized: item.windows.length > 0 && shown.length === 0 };
}

/** Hotaru: a Dashi app's icon is lit while the app runs and shows (minimized, it isn't). */
export const isLit = (running: boolean, state: KeyState): boolean => running && !state.minimized;

/** The mark under a key: the Dock's dot (4, the app in front 10) or the taskbar's dash (6, the window in front 16). */
export function keyMark(state: KeyState, place: KeyPlace): { width: number; pink: boolean; strong: boolean } {
  const long = state.attention || (state.front && !state.minimized);
  if (place === "dock") return { width: state.front && !state.attention && !state.minimized ? 10 : 4, pink: state.attention, strong: true };
  return { width: long ? 16 : 6, pink: state.attention, strong: long };
}
