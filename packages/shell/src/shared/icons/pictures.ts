/**
 * An icon's picture for one look (design.html IC-1, IC-5, IC-6): the tile on its 1024 drawing, the 32 or 16 px
 * drawing below a size, or the glyph alone for the taskbar; Light or Dark, off or running (Hotaru). Each is an SVG the
 * Metal host rasterizes once at twice its size and caches (resvg, as Chrome draws the Mochi set's frames), so nothing is
 * live. Its canvas reaches past the tile (the shadow, the light), so `frame` says how to lay it over a tile's box.
 */

import { BARE_MARGIN, BARE_SHARE, bareSvg } from "./lib/bare.ts";
import { RUNNING } from "./lib/hotaru.ts";
import { smallSvg } from "./lib/small.ts";
import { MARGIN, tileSvg } from "./lib/tile.ts";
import type { Dashicon, IconLook } from "./types.ts";

/** Below these tile sizes (points) the 32 and 16 px drawings are drawn instead of the 1024 one (IC-6). */
export const SMALL_BELOW = { 32: 20, 16: 12 } as const;

/** The sizes (points) a big tile is drawn at: a box is drawn from the smallest that holds it, scaled down by the GPU. */
const SIZES = [24, 32, 48, 64, 96, 128, 192, 256] as const;

export type Drawing = "tile" | "small32" | "small16" | "bare";

/**
 * Which drawing a look takes, and the side its SVG says (the host rasterizes at twice that): a big tile's canvas at the
 * smallest size that holds the box; a small drawing's at half its grid, so it is rasterized on its own pixels.
 */
export function drawingOf(look: Pick<IconLook, "host" | "size">): { drawing: Drawing; side: number } {
  const at = (drawing: Drawing): number => +((SIZES.find((each) => each >= look.size) ?? 256) * canvasRatio(drawing)).toFixed(3);
  if (look.host === "bare") return { drawing: "bare", side: at("bare") };
  if (look.size < SMALL_BELOW[16]) return { drawing: "small16", side: 8 };
  if (look.size < SMALL_BELOW[32]) return { drawing: "small32", side: 16 };
  return { drawing: "tile", side: at("tile") };
}

/** How much wider than the tile (or a bare glyph's box) a drawing's whole canvas is. */
export function canvasRatio(drawing: Drawing): number {
  if (drawing === "tile") return (1024 + 2 * MARGIN) / 896;
  if (drawing === "small32") return 32 / 28;
  if (drawing === "small16") return 16 / 14;
  return (1024 + 2 * BARE_MARGIN) / 1024 / BARE_SHARE;
}

/** Where a drawing's canvas goes for a tile of `size`: its side, and how far up and left of the tile's box it starts. */
export function frameOf(drawing: Drawing, size: number): { side: number; offset: number } {
  const side = size * canvasRatio(drawing);
  return { side, offset: (size - side) / 2 };
}

/** The SVG for `icon` in `look`. */
export function iconSvg(icon: Dashicon, look: IconLook): string {
  const { drawing, side } = drawingOf(look);
  const level = look.lit ? RUNNING : 0;
  switch (drawing) {
    case "bare":
      return bareSvg(icon, look.mode, look.lit, side);
    case "small32":
      return smallSvg(icon, 32, look.mode, level, side);
    case "small16":
      return smallSvg(icon, 16, look.mode, 0, side);
    default:
      return tileSvg(icon, look.mode, level, look.host === "dock" ? "dock" : "solid", side);
  }
}
