/**
 * The session's mice, wired to the shell's own actions (boot/keys.ts): the
 * gesture button swipes as three fingers do (gestures.ts), the other
 * actions run as the keymap's bindings do (shortcuts.ts), a shortcut goes to
 * the focused window. dashi-logitech is asked on the system bus (system/), and a
 * development run leaves the host's mice alone (a fake
 * service on the session bus it drives).
 */

import type { Compositor } from "../compositor/index.ts";
import { type GestureActions, swipeDriver } from "../gestures.ts";
import { miceClient } from "../hardware/index.ts";
import { runBinding, type ShellActions } from "../shortcuts.ts";
import { hardwareBus, isDevelopmentRun } from "../system/index.ts";
import { startMouse } from "./start.ts";
import type { MouseHands } from "./types.ts";

/** The hands a mouse's buttons use: the trackpad's swipe, the keyboard's bindings. */
export function shellHands(compositor: Compositor, actions: ShellActions, gestures: GestureActions): MouseHands {
  return {
    swipe: swipeDriver(gestures),
    toggleOverview: () => actions.overview.toggle(),
    binding: (name) => void runBinding(name, null, compositor, actions).catch((error) => console.error(`dashi-shell: the mouse's “${name}” failed:`, error)),
    shortcut: (chord) =>
      void compositor
        .windows()
        .then((windows) => {
          const focused = windows.find((window) => window.focused);
          if (focused) return compositor.sendKeys({ window: focused.id, chord });
        })
        .catch((error) => console.error(`dashi-shell: the mouse's shortcut ${chord} failed:`, error)),
  };
}

/** Starts the mice for this session; returns a stop function. */
export function startSessionMouse(compositor: Compositor, actions: ShellActions, gestures: GestureActions): () => void {
  return startMouse({
    mice: miceClient(hardwareBus()),
    hands: shellHands(compositor, actions, gestures),
    // A development run with the fake service on the session bus (DASHI_HARDWARE_BUS=session) drives the fake.
    development: isDevelopmentRun(process.env) && process.env.DASHI_HARDWARE_BUS !== "session",
  });
}
