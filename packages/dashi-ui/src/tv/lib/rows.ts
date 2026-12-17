/** The ring among rows of things: Left and Right go along a row, Up and Down to what is nearest. Pure. */

import type { Direction } from "./types.ts";

/** Somewhere the ring can stop: its place in the row's list, and how far right of the screen's middle it is. */
export interface Stop {
  index: number;
  x: number;
}
/** Each row's stops; one with none is passed over. */
export type RowsOf<Row extends string> = Readonly<Record<Row, readonly Stop[]>>;
export interface PlaceIn<Row extends string> {
  row: Row;
  index: number;
}

const nearest = (stops: readonly Stop[], x: number): Stop | undefined =>
  stops.reduce<Stop | undefined>((best, stop) => (best && Math.abs(best.x - x) <= Math.abs(stop.x - x) ? best : stop), undefined);

/** One step of the ring among the rows, `order` from the top; it stops at the edges. */
export function moveIn<Row extends string>(order: readonly Row[], rows: RowsOf<Row>, at: PlaceIn<Row>, direction: Direction): PlaceIn<Row> {
  const stops = rows[at.row];
  const here = stops.findIndex((stop) => stop.index === at.index);
  if (direction === "left" || direction === "right") {
    const next = stops[here + (direction === "left" ? -1 : 1)];
    return next ? { row: at.row, index: next.index } : at;
  }
  const from = order.indexOf(at.row);
  const ahead = direction === "down" ? order.slice(from + 1) : order.slice(0, from).reverse();
  const row = ahead.find((name) => rows[name].length > 0);
  const next = row && nearest(rows[row], stops[here]?.x ?? 0);
  return row && next ? { row, index: next.index } : at;
}
