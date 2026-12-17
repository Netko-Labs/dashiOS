/**
 * What the keys do on a TV (docs/tv/design.md, "The remote"): the remote's TV button and a ❖ tap are the home, its Power
 * turns the screen off, the volume and playing keys work anywhere. Of the desktop's keys a keyboard has here only what
 * types and moves in text (keymap.ts): no Spaces, no switcher, no launcher.
 */

import type { Compositor } from "../../compositor/index.ts";
import { KEYMAP, type Keymap } from "../../keymap/index.ts";
import { HARDWARE_BINDINGS } from "../../system/index.ts";

const HOME = "tv-home";
const SCREEN_OFF = "tv-screen-off";
const LOCK = "lock-screen";
const POWER = "power-key";

const KEPT: ReadonlySet<string> = new Set([...HARDWARE_BINDINGS, LOCK, POWER]);

/** dashi-remote sends KEY_HOMEPAGE for the TV button and KEY_DISPLAY_OFF for Power. */
export const TV_KEYMAP: Keymap = {
  ...KEYMAP,
  rules: [
    { when: "XF86HomePage", bind: HOME },
    { when: "XF86DisplayOff", bind: SCREEN_OFF },
    ...KEYMAP.rules.filter((rule) => rule.bind === undefined || KEPT.has(rule.bind)),
  ],
};

export interface KeyActs {
  home: () => void;
  screenOff: () => void;
  lock: () => void;
  powerKey: () => void;
  /** Volume, mute, playing. */
  hardware: (name: string) => Promise<boolean>;
  isLocked: () => boolean;
}

/** Returns the stop. */
export function startTvKeys(compositor: Pick<Compositor, "keymap" | "on">, acts: KeyActs): () => void {
  compositor.keymap(TV_KEYMAP).catch((error) => console.error("dashi-shell: dashi-comp refused the TV's keymap:", error));
  const named: Readonly<Record<string, () => void>> = { [HOME]: acts.home, [SCREEN_OFF]: acts.screenOff, [LOCK]: acts.lock, [POWER]: acts.powerKey };
  return compositor.on((event) => {
    if (acts.isLocked()) return;
    if (event.event === "super" && event.phase === "tap") acts.home();
    if (event.event !== "binding") return;
    const act = named[event.name];
    if (act) act();
    else acts.hardware(event.name).catch((error) => console.error(`dashi-shell: “${event.name}” failed:`, error));
  });
}
