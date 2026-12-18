/**
 * Sort By: how a place (All Notes, a folder) lists its notes, pinned ones
 * first in each: by the date they were edited (the default), the date they
 * were made, or their title. Each place's choice is kept in the sidecar
 * beside the pinned notes, so it holds wherever the notes are opened.
 */

import { readSidecar, updateSidecar } from "./lib/sidecar.ts";
import type { NoteOrder, Orders } from "./types.ts";

/** A place that keeps an order: All Notes, or a folder ("" the default one). */
export type OrderPlace = { kind: "all" } | { kind: "folder"; name: string };

export const DEFAULT_ORDER: NoteOrder = "edited";

/** Every place's order as the sidecar keeps it. */
export function noteOrders(root: string): Orders {
  return readSidecar(root).orders;
}

/** The order `place` lists its notes in. */
export function orderOf(orders: Orders, place: OrderPlace): NoteOrder {
  return (place.kind === "all" ? orders.all : orders.folders[place.name]) ?? DEFAULT_ORDER;
}

/** Keeps `order` for `place`. */
export function setNoteOrder(root: string, place: OrderPlace, order: NoteOrder): void {
  updateSidecar(root, (sidecar) => {
    if (place.kind === "all") sidecar.orders.all = order;
    else sidecar.orders.folders[place.name] = order;
  });
}

interface Orderable {
  pinned: boolean;
  modified: number;
  created: number;
  title: string;
}

const byTitle = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** The notes in `order`, pinned ones first. */
export function orderNotes<T extends Orderable>(notes: readonly T[], order: NoteOrder): T[] {
  const within = (a: T, b: T): number => {
    if (order === "title") return byTitle.compare(a.title, b.title) || b.modified - a.modified;
    if (order === "created") return b.created - a.created || b.modified - a.modified;
    return b.modified - a.modified;
  };
  return [...notes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || within(a, b));
}
