/** Spaces' public types: the state the compositor reports, the names people give, a swipe's step. */

export interface SpacesState {
  count: number;
  /** The Space that shows (on the screen the pointer is on, when each screen has its own), from 0. */
  current: number;
  /**
   * The rows: each screen's own Desktops, or one row every screen shares (`screen` null), each
   * with the Space it shows (decisions.md D1640). Absent from a compositor older than 0.20: one
   * shared row, as `count` and `current` say.
   */
  rows?: readonly SpaceRow[];
}

/** One row of Spaces: its screen (an output's name; null: every screen's), its Spaces in order, and the one it shows. */
export interface SpaceRow {
  screen: string | null;
  spaces: readonly number[];
  current: number;
}

/** A Space someone follows (SpacesController `follow`): where it is now, or null once it was removed. */
export interface SpaceRef {
  index: number | null;
}

export type SpaceNames = (string | null)[];

export type SwipeStep =
  | { kind: "none" }
  /** Mission Control opens (up) or closes (down). */
  | { kind: "overview"; open: boolean }
  /** Hold the switch to `target` this far along. */
  | { kind: "space-hold"; target: number; progress: number }
  /** Let the switch to `target` finish. */
  | { kind: "space-finish"; target: number }
  /** Go back to `origin` from wherever the switch got to. */
  | { kind: "space-back"; origin: number };
