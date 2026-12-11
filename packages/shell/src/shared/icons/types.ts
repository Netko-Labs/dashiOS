/** The icons' public types (design.html "Icons"). */

import type { DashiconSource } from "./lib/schema.ts";
import type { V2Source } from "./lib/schema-v2.ts";
import type { IconMode } from "./lib/tones.ts";

/** What a `.dashicon` folder adds to its icon.json: its key (the folder's name) and its symbolic drawing. */
interface Bundle {
  /** `files` for `files.dashicon`. */
  key: string;
  /** symbolic.svg's text: Dashi's 16 grid, `currentColor` only (IC-7). */
  symbolicSvg: string;
}

/** A Nyūhaku `.dashicon` (a glyph on milk glass): the icons with no v2 design yet. */
export type NyuhakuIcon = DashiconSource & Bundle;

/** An icons v2 `.dashicon` (the object fills the squircle, IC2-1). */
export type V2Icon = V2Source & Bundle;

/** A `.dashicon` read from its folder, in either system (`system` tells them apart). */
export type Dashicon = NyuhakuIcon | V2Icon;

/**
 * Which picture of an icon to draw: Light or Dark, where (a tile over its own ground, a tile on the Dock's glass, or
 * the glyph alone on the taskbar's), and how big a tile in points (it picks the 32 or 16 drawing below a size, IC-6).
 */
export interface IconLook {
  mode: IconMode;
  host: "solid" | "dock" | "bare";
  /** The tile's side in points (a bare glyph's box). */
  size: number;
  /** Today's day of the month, for an icon that shows it (Calendar, IC2-7): today when left out. */
  day?: number;
  /**
   * By night, the tile's side in device pixels where it is shown at rest (its side in points × the window's scale):
   * its edge (IC2-8) is drawn one device pixel wide there. Left out, or by day, no edge.
   */
  deviceSide?: number;
}
