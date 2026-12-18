/** The ring on a grid of tiles, rows filled from the left: where a direction takes it, and which rows show. Pure. */

import type { Direction } from "./types.ts";

/** A week. */
const DAYS_ACROSS = 7;

/**
 * One step of the ring from tile `at` among `count`, `columns` across. It stops at the edges; Down from over the gap
 * a short last row leaves goes to that row's last tile.
 */
export function gridMove(at: number, direction: Direction, count: number, columns: number): number {
  if (count <= 0) return 0;
  const here = Math.max(0, Math.min(at, count - 1));
  const column = here % columns;
  if (direction === "left") return column > 0 ? here - 1 : here;
  if (direction === "right") return column < columns - 1 && here + 1 < count ? here + 1 : here;
  if (direction === "up") return here >= columns ? here - columns : here;
  const lastRow = Math.floor((count - 1) / columns);
  return Math.floor(here / columns) < lastRow ? Math.min(here + columns, count - 1) : here;
}

/** One step of the ring along a row of `count` buttons: left and right, stopping at the ends. */
export function rowMove(at: number, direction: Direction, count: number): number {
  const here = Math.max(0, Math.min(at, count - 1));
  if (direction === "left") return Math.max(0, here - 1);
  return direction === "right" ? Math.min(Math.max(0, count - 1), here + 1) : here;
}

/** How many days a direction takes the ring on a month, seven across: a day sideways, a week up or down. */
export const monthStep = (direction: Direction): number =>
  direction === "left" ? -1 : direction === "right" ? 1 : direction === "up" ? -DAYS_ACROSS : DAYS_ACROSS;

/**
 * The first row that shows, `shown` at once: `first` while the ring's row is among them, else moved the least that
 * brings it in, so the tiles stand still until the ring reaches an edge.
 */
export function gridWindow(first: number, at: number, count: number, columns: number, shown: number): number {
  const rows = Math.ceil(count / columns);
  const row = Math.floor(Math.max(0, Math.min(at, count - 1)) / columns);
  const kept = Math.max(0, Math.min(first, rows - shown));
  if (row < kept) return row;
  return row >= kept + shown ? row - shown + 1 : kept;
}
