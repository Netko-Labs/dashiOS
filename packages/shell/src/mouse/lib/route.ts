/**
 * What a diverted mouse button does (D1674): the service sends what the
 * button did, and the shell carries out the action the person chose for it.
 * The gesture button's Overview is the trackpad's three-finger swipe
 * (gestures.ts `swipeDriver`), fed with the hand's movement; every other
 * action is the keymap binding of the same name (shortcuts.ts `runBinding`),
 * or a chord sent to the focused window.
 */

import type { MouseButtonEvent } from "../../hardware/index.ts";
import type { MouseHands } from "../types.ts";

/** Pixels the swipe moves per inch of hand travel: a short flick of the hand reads as a three-finger swipe. */
export const PIXELS_PER_INCH = 500;
/** The DPI assumed when the mouse doesn't say. */
const DEFAULT_DPI = 1000;
const SHORTCUT = "shortcut:";

/** The keymap's binding each action is (keymap.ts). */
const BINDINGS: Readonly<Record<string, string>> = {
  "desktop-next": "space-right",
  "desktop-previous": "space-left",
  launcher: "launcher",
  "media-play-pause": "media-play-pause",
  "media-next": "media-next",
  "media-previous": "media-previous",
  "volume-up": "volume-up",
  "volume-down": "volume-down",
  "volume-mute": "volume-mute",
};

/** One router per session: at most one gesture is held at a time. */
export function mouseRouter(hands: MouseHands): (event: MouseButtonEvent) => void {
  let held: string | null = null;
  const overview = (event: MouseButtonEvent): void => {
    const key = `${event.mouse}/${event.control}`;
    if (event.phase === "down") {
      // A press whose release was lost (the mouse slept) ends here, going back.
      if (held !== null) hands.swipe.end(true);
      held = key;
      hands.swipe.begin();
    } else if (held === key && event.phase === "move") {
      const scale = PIXELS_PER_INCH / (event.dpi ?? DEFAULT_DPI);
      hands.swipe.update(event.dx * scale, event.dy * scale);
    } else if (held === key) {
      held = null;
      if (!hands.swipe.end(false)) hands.toggleOverview();
    }
  };
  return (event) => {
    if (event.action === "overview") return overview(event);
    if (event.phase !== "down") return;
    if (event.action.startsWith(SHORTCUT)) return hands.shortcut(event.action.slice(SHORTCUT.length));
    const binding = BINDINGS[event.action];
    if (binding) hands.binding(binding);
  };
}
