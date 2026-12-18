/**
 * The windows that were already tiled or filled when the shell started (it
 * was reloaded, or it crashed and came back): which windows are arranged is
 * kept in the shell alone, so without this a filled window's square and its
 * title bar's double-click filled it again, and it could not go back (D1694).
 * A window whose frame is exactly a tile's on its screen is taken as that
 * tile; the frame it had before is gone, so Back gives it a centred one.
 */

import type { Compositor } from "../../compositor/index.ts";
import { centerFrame, type Output, sameRect, TILES, tileFrame, usableFor } from "../../layout.ts";
import { type Arranged, configuredFrame } from "./arrange-frames.ts";

/** How much of the usable area a window goes back to when the frame it had is not known. */
const BACK = { width: 0.7, height: 0.8 };

export async function adoptArranged(compositor: Pick<Compositor, "windows">, outputs: readonly Output[], arranged: Map<number, Arranged>): Promise<void> {
  for (const window of await compositor.windows()) {
    if (arranged.has(window.id) || window.state !== "normal" || window.fullscreen) continue;
    const frame = configuredFrame(window);
    const usable = frame && usableFor(frame, outputs);
    if (!frame || !usable) continue;
    // Fill first: on a small screen a tile's least size can be the whole area too.
    const tile = [...TILES].reverse().find((each) => sameRect(tileFrame(each, usable), frame));
    if (!tile) continue;
    const own = centerFrame({ width: Math.round(usable.width * BACK.width), height: Math.round(usable.height * BACK.height) }, usable);
    arranged.set(window.id, { tile, own });
  }
}
