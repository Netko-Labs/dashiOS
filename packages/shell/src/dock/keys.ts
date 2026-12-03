/**
 * The Dock's keys (decisions.md D1134; power-user `mock-keys`): while ❖ is held its first nine apps (the kept ones,
 * then the running ones, as the row shows them) wear ⌥❖1 to ⌥❖9 on raised keycaps over their tiles (the key layer,
 * design.html UI-20), and an autohidden Dock comes out for as long as ❖ is held; those keys press that app from
 * anywhere, as a click on it does (keymap.ts `dock-1` to `dock-9`). The shell's keys (boot/keys.ts) say both; the Dock
 * draws the caps and carries the press out (lib/view.tsx). One Dock, so one of these.
 */

import { type Cell, cell } from "../shared/pill/index.ts";

/** The Dock's slots that have a key. */
export const SLOT_KEYS = 9;

/** The key of the slot at `index` (from 0): "⌥❖1" to "⌥❖9", none past the ninth. */
export const slotKey = (index: number): string | null => (index < SLOT_KEYS ? `⌥❖${index + 1}` : null);

export interface DockKeys {
  /** ❖ is held: the slots wear their keys. */
  shown: Cell<boolean>;
  /** ⌥❖N: press the app in slot `slot` (from 1). */
  press(slot: number): void;
  /** Who carries a press out (the Dock's view, while it is up). */
  onPress(listener: (slot: number) => void): () => void;
}

const pressers = new Set<(slot: number) => void>();

export const dockKeys: DockKeys = {
  shown: cell(false),
  press(slot) {
    for (const listener of pressers) listener(slot);
  },
  onPress(listener) {
    pressers.add(listener);
    return () => pressers.delete(listener);
  },
};
