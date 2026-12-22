/**
 * The Calculator's measures (LA-3): the keypad's grid at its smallest, which
 * sets the window's minimum; the tape beside it, which widens the window by
 * its own width and the minimum with it; and square keys that grow with the
 * window (a zoomed Calculator is a bigger keypad, not stretched keys), the
 * spare height going to the display. Pure.
 */

import { SPACE, scaled } from "@dashios/ui";
import type { Size } from "../../kit/index.ts";

/** A key's side at the smallest. */
export const KEY = 54;
/** Between keys, across and down. */
export const GAP = SPACE.gap;
/** Around the keypad. */
export const PAD = SPACE.button;
/** The display's band: the window controls' strip, the expression line, and the result under it. */
export const DISPLAY = 116;
export const COLUMNS = 4;
export const ROWS = 5;
/** The tape, beside the keypad. */
export const TAPE_WIDTH = 224;

/**
 * The measures that hold words, at text size `size` (TY-3, D1253): a key's least side, the display's band and the
 * tape's width grow with the labels, lines and sums they hold (1: the measures above).
 */
export const keyAt = (size = 1): number => scaled(KEY, size);
export const displayAt = (size = 1): number => scaled(DISPLAY, size);
export const tapeWidthAt = (size = 1): number => scaled(TAPE_WIDTH, size);

/** The smallest window at text size `size`: four keys across, the display and five rows down. */
function keypadLeast(size: number): Size {
  return {
    width: PAD * 2 + keyAt(size) * COLUMNS + GAP * (COLUMNS - 1),
    height: displayAt(size) + keyAt(size) * ROWS + GAP * (ROWS - 1) + PAD,
  };
}

/** The smallest window at the default text size. */
export const MIN_SIZE: Size = keypadLeast(1);

/** The smallest window with the tape shown or not: the tape sits beside the keypad at its smallest, never over it. */
export function leastSize(showsTape: boolean, size = 1): Size {
  const keypad = keypadLeast(size);
  return { width: keypad.width + (showsTape ? tapeWidthAt(size) : 0), height: keypad.height };
}

/** The window after the tape shows or hides: wider or narrower by the tape, never under the least. */
export function sizeWithTape(size: Size, showsTape: boolean, textSize = 1): Size {
  const least = leastSize(showsTape, textSize);
  const tape = tapeWidthAt(textSize);
  const width = showsTape ? size.width + tape : size.width - tape;
  return { width: Math.max(least.width, width), height: Math.max(least.height, size.height) };
}

/** The window at a new text size: never under the least the keypad (and the tape) need at it. */
export function sizeAtTextSize(size: Size, showsTape: boolean, textSize: number): Size {
  const least = leastSize(showsTape, textSize);
  return { width: Math.max(least.width, size.width), height: Math.max(least.height, size.height) };
}

/**
 * A key's side for a keypad column `width` wide in a window `height` tall, at text size `size`: the smaller of a key's
 * width and height, never under the least key.
 */
export function keySide(width: number, height: number, size = 1): number {
  const across = (width - PAD * 2 - GAP * (COLUMNS - 1)) / COLUMNS;
  const down = (height - displayAt(size) - PAD - GAP * (ROWS - 1)) / ROWS;
  return Math.max(keyAt(size), Math.floor(Math.min(across, down)));
}

/**
 * The keypad in a column `width` wide and a window `height` tall: square
 * keys of `side`, the grid centred across the column (`inset` each side, the
 * display's too, so the line, its result and the keys share one right edge),
 * and the display taking the height the keys leave.
 */
export interface KeypadLayout {
  side: number;
  inset: number;
  /** The grid's own height, with the margin under it. */
  height: number;
}

export function keypadLayout(width: number, height: number, size = 1): KeypadLayout {
  const side = keySide(width, height, size);
  const across = side * COLUMNS + GAP * (COLUMNS - 1);
  return {
    side,
    inset: Math.max(PAD, Math.floor((width - across) / 2)),
    height: side * ROWS + GAP * (ROWS - 1) + PAD,
  };
}

/**
 * The keys' type for a key `side` px at text size `size`: 24 for a digit at the smallest key, growing with the key,
 * 44 at most (both times the text size: TY-3, D1253).
 */
export function keyFontSize(side: number, size = 1): number {
  return Math.min(scaled(44, size), Math.round(24 * size * (side / keyAt(size))));
}

/** The expression line's type: as large as fits, from 40 down to 22 (past that the line scrolls to the caret). */
export const LINE_LARGEST = 40;
export const LINE_SMALLEST = 22;

/** The expression line's range at text size `size`. */
export const lineRange = (size = 1): { largest: number; smallest: number } => ({ largest: scaled(LINE_LARGEST, size), smallest: scaled(LINE_SMALLEST, size) });
