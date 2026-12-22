/**
 * The capture card's measures (card.tsx, board 2) and where its parts sit on
 * its surface, so the surface takes the pointer only on what is drawn
 * (`input-region`). The surface is anchored to the screen's bottom right
 * corner; its parts are placed from that corner.
 */

import { MENU, type MenuRowKind, menuHeight, RADIUS } from "@dashios/ui";

/** The card's width and its corner (board 2: radius 14). */
export const CARD_WIDTH = 280;
export const CARD_RADIUS = RADIUS.panelList;
/** The card's padding, and the gaps between its picture, its line and its row. */
export const CARD_PAD = 10;
export const CARD_GAP = 8;
/** The picture's box: the card's width less its padding, at most this tall. */
export const PICTURE_WIDTH = CARD_WIDTH - 2 * CARD_PAD;
export const PICTURE_MAX = 150;
export const PICTURE_MIN = 72;
/** The line under the picture and the row of buttons. */
export const LINE_HEIGHT = 16;
export const ROW_HEIGHT = 28;
/** The time bar along the card's foot. */
export const BAR_HEIGHT = 2;
/** Each card behind the front one shows this much above it, and is this much narrower each side. */
export const PEEK_STEP = 7;
export const PEEK_INSET = 9;
/** The card from the screen's corner, and room round it for its shadow. */
export const MARGIN = 16;
/** The surface: room for the card, two peeks, and the menu above. */
export const SURFACE_WIDTH = CARD_WIDTH + 2 * MARGIN;
export const MENU_ROOM = 380;
export const SURFACE_HEIGHT = MENU_ROOM + 2 * PEEK_STEP + cardHeight(PICTURE_MAX) + MARGIN;

/** The picture's height for a capture `width` × `height`, in the box. */
export function pictureHeight(width: number, height: number): number {
  if (width <= 0 || height <= 0) return PICTURE_MAX;
  return Math.round(Math.min(PICTURE_MAX, Math.max(PICTURE_MIN, (PICTURE_WIDTH * height) / width)));
}

/** The card's height for a picture `picture` tall. */
export function cardHeight(picture: number): number {
  return CARD_PAD + picture + CARD_GAP + LINE_HEIGHT + CARD_GAP + ROW_HEIGHT + CARD_PAD;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The card and its peeks, on the surface (`peeks` behind it). */
export function cardRect(picture: number, peeks: number): Rect {
  const height = cardHeight(picture) + peeks * PEEK_STEP;
  return { x: MARGIN, y: SURFACE_HEIGHT - MARGIN - height, width: CARD_WIDTH, height };
}

/** The menu's room above the card. */
const MENU_GAP = 4;

/** The menu's place: its foot just above the card's top (and its peeks'), its left at the card's. */
export function menuRect(rows: readonly MenuRowKind[], card: Rect, width: number = MENU.minWidth): Rect {
  const height = Math.min(menuHeight(rows), Math.max(0, card.y - MENU_GAP));
  return { x: card.x, y: Math.max(0, card.y - height - MENU_GAP), width, height };
}
