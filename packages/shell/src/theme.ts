/**
 * The shell's metrics: macOS proportions for the menu bar, the Dock, and the
 * taskbar. The palettes are @dashi/ui's (`useColors`).
 */

import { currentTextSize, RADIUS, SPACE, scaled } from "@dashi/ui";

/** The menu bar's one row at the default text size (VS-1). */
export const MENU_BAR_HEIGHT = 28;

/**
 * The bar at a text size (D1165, VS-1): 28 at Default, growing with the words it holds (32, 36, 42 at Largest),
 * always one row. A bar opens at it and follows a change at once (boot/lib/bar-rows.ts, D1252).
 */
export const menuBarHeight = (textSize: number): number => scaled(MENU_BAR_HEIGHT, textSize);

/** The bar's row now, at the shell's text size: where a surface hung under the bar (a menu, a tip) starts (D1252). */
export const barHeightNow = (): number => menuBarHeight(currentTextSize());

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
  /**
   * What an app says on its key (DK-3, AN-5; the Mochi set's `bar.js`): a count, a pill `height` tall (at least as wide),
   * `padding` at its sides, its left `right` in from the glyph's right edge and its top `up` over the glyph's, ringed
   * `ring` in the bar's twin; a progress, a bar `width` wide in the marks' place, as tall as a mark.
   */
  badge: { height: 15, padding: SPACE.xs, right: 8, up: 5, ring: 1.5 },
  progress: { width: 28 },
  /**
   * The hover pictures (AN-5; the taskbar round's `thumbs.js`): regular glass, `pad` round its cards, `above` over the
   * bar and kept `edge` in from its ends; cards `card` wide (down to `least`, `most` at once), `gap` apart, `cardPad`
   * in at their sides and foot; a card's head `head` tall (the app's tile `tile`, its title, ✕ while pointed at),
   * `headGap` over the window's live picture, `picture` tall.
   */
  pictures: {
    card: 196,
    least: 120,
    most: 8,
    pad: SPACE.m,
    gap: SPACE.m,
    cardPad: SPACE.m,
    head: 24,
    headGap: SPACE.s,
    picture: 108,
    tile: 16,
    above: SPACE.m,
    edge: SPACE.m,
  },
} as const;
