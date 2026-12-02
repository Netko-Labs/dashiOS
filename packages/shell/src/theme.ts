/**
 * The shell's metrics: macOS proportions for the menu bar, the Dock, and the
 * taskbar. The palettes are @dashi/ui's (`useColors`).
 */

import { RADIUS, SPACE } from "@dashi/ui";

export const MENU_BAR_HEIGHT = 28;

export const DOCK = {
  /** The tile's side (IC-1): the squircle 44, as the Mochi frames draw it; its shadow reaches past it. */
  icon: 44,
  gap: SPACE.s,
  /** Panel padding around the icons; the bottom leaves room for the dot. */
  paddingX: SPACE.m,
  paddingTop: SPACE.s,
  paddingBottom: SPACE.xs,
  dot: 4,
  radius: RADIUS.dock,
  /** Gap between the Dock and the bottom edge. */
  margin: SPACE.s,
} as const;

/** The Dock panel's height: icon, the running dot under it, and padding. */
export const DOCK_HEIGHT = DOCK.paddingTop + DOCK.icon + 3 + DOCK.dot + DOCK.paddingBottom;

/**
 * The taskbar style of the Dock (dock/lib/taskbar.tsx; design.html AN-5, the Mochi set's `bar.js` SIZES.regular): a
 * bar across the screen's bottom edge, icons only. Each key is a column `pitch` wide; its plate (where its lamps lie)
 * `plate` square, centred; its glyph `glyph` in the plate, a little above its centre; its marks under it.
 */
export const TASKBAR = {
  height: 48,
  pitch: 44,
  plate: 40,
  glyph: 24,
  /** How far the glyph sits above the plate's centre, leaving its marks room. */
  glyphLift: 1.5,
  /** The bar's own room at each end. */
  inset: 4,
  /** Start's and search's wash under the pointer. */
  radius: 8,
  /** Between the bar and a menu opened from it. */
  menuGap: 6,
  /** The marks (AN-2): a dash per window, the first long in front; 3 tall, 3 apart, their top this far over the plate's foot. */
  mark: { short: 6, long: 16, height: 3, apart: 3, inset: 6, run: 0.62, strong: 0.88 },
} as const;
