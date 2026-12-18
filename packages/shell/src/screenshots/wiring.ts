/**
 * How the shell's screenshot tools (boot/overlays.tsx) meet the compositor:
 * ⇧❖4's selection held, read and taken from the still (D1520), and the
 * captures a person takes brought to the capture card, the selection ended
 * when the compositor lets go of the screen by itself (D1522).
 */

import type { Compositor } from "../compositor/index.ts";
import type { CaptureCards } from "./card/index.ts";
import { forgetHold, holdScreen, letGo } from "./lib/held.ts";
import { LOUPE_PIXELS } from "./lib/loupe.tsx";
import type { AreaCaptureDeps } from "./screenshot-area.tsx";
import { onScreenshot, takeScreenshot } from "./screenshots.ts";

type Needs = Pick<Compositor, "capture" | "freeze" | "thaw" | "frozenPixels">;

/** The selection's hold: every screen held first, the loupe's pixels from it, and what is chosen taken from it. */
export function heldArea(compositor: Needs): Pick<AreaCaptureDeps, "hold" | "release" | "pixels" | "captureArea" | "captureHeldWindow"> {
  return {
    hold: () => holdScreen(compositor),
    release: (hold) => letGo(compositor, hold),
    pixels: (hold, at) => compositor.frozenPixels({ frozen: hold.id, x: at.x, y: at.y, size: LOUPE_PIXELS }).catch(() => null),
    captureArea: (rect, hold) => takeScreenshot(compositor, { rect, ...(hold ? { frozen: hold.id } : {}) }),
    captureHeldWindow: (window, shadow, hold) => takeScreenshot(compositor, { window, shadow, frozen: hold.id }),
  };
}

/** Each capture a person takes goes to `cards`; a hold the compositor ended (not one replaced by the next) ends the selection. */
export function watchCaptures(compositor: Pick<Compositor, "on"> | null, cards: CaptureCards | null, endSelection: () => void): () => void {
  const stopCards = onScreenshot((taken) => void cards?.taken(taken));
  const stopThawed = compositor?.on((event) => {
    if (event.event !== "thawed") return;
    forgetHold(event.id);
    if (event.reason !== "replaced") endSelection();
  });
  return () => {
    stopCards();
    stopThawed?.();
    cards?.close();
  };
}
