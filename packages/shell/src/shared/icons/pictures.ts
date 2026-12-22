/**
 * An icon's picture for one look (design.html IC-1, IC-6): the tile on its 1024 drawing, the 32 or 16 px drawing below
 * a size, or the glyph alone for the taskbar; Light or Dark. One still picture per mode, running or not (IC-5, D1410).
 * Each is an SVG the Metal host rasterizes once at twice its size and caches (resvg, as Chrome draws the Mochi set's
 * frames), so nothing is live. Its canvas reaches past the tile (the shadow), so `frame` says how to lay it over a
 * tile's box.
 */

import { ICON_EDGE } from "@dashios/ui";
import { BARE_MARGIN, BARE_SHARE, bareSvg } from "./lib/bare.ts";
import { smallSvg } from "./lib/small.ts";
import { MARGIN, tileSvg } from "./lib/tile.ts";
import { shapesIn } from "./lib/v2-palette.ts";
import { today, v2BareSvg, v2SmallSvg, v2TileSvg } from "./lib/v2-tile.ts";
import type { Dashicon, IconLook, V2Icon } from "./types.ts";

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

/** Whether `icon` shows today's date (Calendar, IC2-7), so its picture changes at midnight. */
export const showsDate = (icon: Dashicon): boolean =>
  icon.system === "v2" && [icon.shapes, icon.sizes["32"].shapes, icon.sizes["16"].shapes].some((items) => shapesIn(items).some((shape) => shape.date));

/** How many units of its grid a drawing's squircle spans: the 1024 tile's (the bare picture's too) 896, the 32's 28, the 16's 14. */
const TILE_UNITS: Record<Drawing, number> = { tile: 896, bare: 896, small32: 28, small16: 14 };

/**
 * How wide a drawing's edge is (IC2-8), in its grid's units: `ICON_EDGE.devicePx` device pixels where the tile is shown
 * `look.deviceSide` device pixels wide. None by day, or when the side isn't known.
 */
export function edgeUnits(drawing: Drawing, look: Pick<IconLook, "mode" | "deviceSide">): number {
  if (look.mode !== "dark" || !look.deviceSide || look.deviceSide <= 0) return 0;
  return +((TILE_UNITS[drawing] * ICON_EDGE.devicePx) / look.deviceSide).toFixed(4);
}

/** An icons v2 picture in `look`: one opaque tile, the same over its own ground and on the Dock (IC2-5), edged by night. */
function v2Svg(icon: V2Icon, look: IconLook): string {
  const { drawing, side } = drawingOf(look);
  const day = look.day ?? today();
  const edge = edgeUnits(drawing, look);
  if (drawing === "bare") return v2BareSvg(icon, look.mode, side, day, edge);
  if (drawing === "small32" || drawing === "small16") return v2SmallSvg(icon, drawing === "small32" ? 32 : 16, look.mode, side, day, edge);
  return v2TileSvg(icon, look.mode, side, MARGIN, day, edge);
}

/** The SVG for `icon` in `look`. */
export function iconSvg(icon: Dashicon, look: IconLook): string {
  if (icon.system === "v2") return v2Svg(icon, look);
  const { drawing, side } = drawingOf(look);
  switch (drawing) {
    case "bare":
      return bareSvg(icon, look.mode, side);
    case "small32":
      return smallSvg(icon, 32, look.mode, side);
    case "small16":
      return smallSvg(icon, 16, look.mode, side);
    default:
      return tileSvg(icon, look.mode, look.host === "dock" ? "dock" : "solid", side);
  }
}
