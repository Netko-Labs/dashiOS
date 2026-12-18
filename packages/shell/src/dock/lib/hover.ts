/**
 * Which Dock icon is under the pointer, for its label and magnification (DK-2, DK-6). Metal tells each view only that
 * the pointer came onto it or left it, so between two icons (the gap, a divider) no icon has it: the icon last under it
 * stays the one, as long as the pointer is still on the panel or on an icon (a magnified icon reaches above the panel).
 * Only when it has left both is there none, so a move along the row never passes through "none" and the row never
 * shrinks back between two icons (D1415). Pure.
 */

import type { Bounds } from "@mirinjs/metal";

/** The icon under the pointer: its key, its place in the row (dividers left out), its name and its bounds. */
export interface Hovered {
  key: string;
  index: number;
  name: string;
  bounds: Bounds | null;
}

export interface HoverState {
  /** The icon the pointer came onto last, while the pointer is still on the panel or an icon. */
  last: Hovered | null;
  /** The icon the pointer is on now, if any. */
  onKey: string | null;
  /** The pointer is on the panel's glass. */
  onPanel: boolean;
}

export const NO_HOVER: HoverState = { last: null, onKey: null, onPanel: false };

/** Off both the panel and every icon, nothing is kept. */
const settled = (state: HoverState): HoverState => (state.onKey === null && !state.onPanel ? NO_HOVER : state);

/** The pointer came onto icon `key` (`hovered`), or left it (null). */
export function hoverKey(state: HoverState, key: string, hovered: Hovered | null): HoverState {
  if (hovered) return { ...state, last: hovered, onKey: key };
  return state.onKey === key ? settled({ ...state, onKey: null }) : state;
}

/** The pointer came onto the panel's glass, or left it. */
export const hoverPanel = (state: HoverState, inside: boolean): HoverState => settled({ ...state, onPanel: inside });

/** The icon the label names and magnification grows round. */
export const shownHover = (state: HoverState): Hovered | null => state.last;
