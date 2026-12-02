/** The icons' public types (design.html "Icons"). */

import type { DashiconSource } from "./lib/schema.ts";
import type { IconMode } from "./lib/tones.ts";

/** A `.dashicon` read from its folder: icon.json parsed, its key (the folder's name) and its symbolic drawing. */
export interface Dashicon extends DashiconSource {
  /** `files` for `files.dashicon`. */
  key: string;
  /** symbolic.svg's text: Dashi's 16 grid, `currentColor` only (IC-7). */
  symbolicSvg: string;
}

/**
 * Which picture of an icon to draw: Light or Dark, running (Hotaru's reflection) or not, where (a tile over its own
 * ground, a tile on the Dock's glass, or the glyph alone on the taskbar's), and how big a tile in points (it picks the
 * 32 or 16 drawing below a size, IC-6).
 */
export interface IconLook {
  mode: IconMode;
  lit: boolean;
  host: "solid" | "dock" | "bare";
  /** The tile's side in points (a bare glyph's box). */
  size: number;
}
