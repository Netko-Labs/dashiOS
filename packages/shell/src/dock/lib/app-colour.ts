/**
 * What Andon and Hotaru read of a Dock or taskbar key: the app's own colour (its `.dashicon`'s tile; another maker's
 * app, its glow from Dashi's list of known apps, else none: AN-2, IC-8), and its state (AN-2): in front, asking,
 * minimized, under the pointer. Pure.
 */

import { RISTRETTO } from "@dashi/ui";
import type { DockItem } from "../../apps.ts";
import { dashicon, dashiconKey, type IconMode, otherGlow } from "../../shared/icons/index.ts";
import type { KeyState } from "./andon.ts";

/** The colour of the app whose icon is `icon`: its tile's tone in `mode`; another app's glow (known, or measured); or null. */
export function appColour(icon: string, mode: IconMode, appId = ""): string | null {
  const key = dashiconKey(icon);
  const own = key ? dashicon(key) : null;
  if (own) return RISTRETTO[own.tile][mode];
  return otherGlow(icon, appId);
}

/** A key's state from its windows and what the Dock knows. */
export function keyState(item: Pick<DockItem, "windows">, flags: { hover: boolean; attention: boolean; drag?: boolean; pressed?: boolean }): KeyState {
  const shown = item.windows.filter((window) => !window.minimized);
  return {
    hover: flags.hover,
    pressed: flags.pressed ?? false,
    front: shown.some((window) => window.activated),
    attention: flags.attention,
    minimized: item.windows.length > 0 && shown.length === 0,
    drag: flags.drag ?? false,
  };
}

/** Hotaru: a Dashi app's icon is lit while the app runs and shows (minimized, it isn't). */
export const isLit = (running: boolean, state: KeyState): boolean => running && !state.minimized;
