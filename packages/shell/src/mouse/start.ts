/**
 * The mice in the session (docs/hardware.md, "Mice"; D1670–D1679): the
 * shell tells dashi-logitech who drives them (Dashi, or OpenLogi while its
 * agent runs), and carries out what a diverted button did: the gesture
 * button is the trackpad's three-finger swipe, the other actions keymap
 * bindings. A development run never drives the host's mice.
 */

import type { MiceApi, MouseButtonEvent } from "../hardware/index.ts";
import { openLogiRuns } from "./lib/openlogi.ts";
import { mouseRouter } from "./lib/route.ts";
import type { MouseHands } from "./types.ts";

/** How often to look whether OpenLogi's agent came or went. */
export const OPENLOGI_POLL_MS = 5000;

export interface MouseNeeds {
  mice: MiceApi;
  hands: MouseHands;
  /** A development run: the host's mice are left alone. */
  development: boolean;
  /** Whether OpenLogi's agent runs now. */
  openLogi?: () => Promise<boolean>;
  pollMs?: number;
}

/** Drives the mice and routes their buttons; returns a stop function. */
export function startMouse(needs: MouseNeeds): () => void {
  if (needs.development) return () => {};
  const route = mouseRouter(needs.hands);
  const stopButtons = needs.mice.onButton((event: MouseButtonEvent) => route(event));
  const openLogi = needs.openLogi ?? (() => openLogiRuns());
  let stopped = false;
  // Each look reads who drives now, so a service that restarted, or a `dashi-logitech` run by hand that
  // gave the mice back, is driven again within a look.
  const look = async (): Promise<void> => {
    const runs = await openLogi().catch(() => false);
    const status = await needs.mice.list();
    if (stopped || !status) return;
    if (status.driver !== (runs ? "other" : "dashi")) await needs.mice.drive(runs ? "openlogi" : "");
  };
  void look();
  const timer = setInterval(() => void look(), needs.pollMs ?? OPENLOGI_POLL_MS);
  return () => {
    stopped = true;
    clearInterval(timer);
    stopButtons();
  };
}
