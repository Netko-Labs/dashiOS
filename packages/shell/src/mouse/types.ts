import type { SwipeDriver } from "../gestures.ts";

/** What the mouse's buttons are carried out with: the same actions the trackpad and the keyboard use. */
export interface MouseHands {
  /** The trackpad's swipe (gestures.ts). */
  swipe: SwipeDriver;
  /** Mission Control open or closed: a press and release that went nowhere. */
  toggleOverview(): void;
  /** A keymap binding, as the keyboard runs it (shortcuts.ts `runBinding`). */
  binding(name: string): void;
  /** A chord ("ctrl+shift+z") to the focused window. */
  shortcut(chord: string): void;
}
