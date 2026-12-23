import { MOTION } from "@dashios/ui";
import type { Compositor } from "../compositor/index.ts";
import { type OpenOverlay, openOverlay } from "../overlay.tsx";
import { ResidentHost } from "../resident/index.ts";
import { METAL_HOST } from "../shared/apps/index.ts";
import { BUDGET } from "./budget.ts";
import { logTiming, sinceOpen } from "./timing.ts";

/**
 * The launcher's motion (docs/design.html, Motion): it fades in from 0.96 of its size over
 * 160 ms (the compositor's `layer-motion`), and its list follows its rows' height over 120 ms
 * (a resident host's `heightTransitionMs`), both ease-out cubic, both off with Reduce Motion.
 */
export const LAUNCHER_MOTION = { namespace: "dashi.launcher", openMs: MOTION.open, fromScale: 0.96, heightMs: MOTION.quick } as const;

/**
 * The launcher's own host, kept for the session and shown and hidden (resident/). With a
 * host binary that can't do that, it opens on the warm host as other overlays do.
 */
export function residentSurface(keyboard: { ready(): void }, compositor: Compositor | null): { resident: ResidentHost; open: OpenOverlay } {
  const resident = new ResidentHost(METAL_HOST, {
    visibility: compositor ? (visible) => compositor.layerVisibility({ namespace: LAUNCHER_MOTION.namespace, visible }) : undefined,
    onFrame: (ms) => {
      logTiming("open → first frame", sinceOpen() ?? ms, BUDGET.openMs, "resident host");
      keyboard.ready();
    },
  });
  const open: OpenOverlay = (options, element, onClosed) => {
    const shown = resident.open(options, element, onClosed);
    if (shown) return shown;
    const opened = sinceOpen();
    if (opened !== null) logTiming("open → surface asked", opened, BUDGET.openMs, "no resident host: first frame not reported");
    // An older host reports no first frame: its answer to a layout question says it is up.
    return openOverlay(options, element, onClosed, (host) => {
      host.onEvent((event) => {
        const kind: string = event.type;
        if (kind === "layout" || kind === "frame") keyboard.ready();
      });
      host.simulate({ kind: "layout" });
    });
  };
  return { resident, open };
}
