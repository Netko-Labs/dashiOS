/**
 * The small JSON file next to the notes (`.dashi-notes.json` in the root) for
 * what Markdown can't hold: which notes are pinned, and where each note in
 * Recently Deleted came from and when it was deleted, and the order each place
 * lists its notes in (Sort By). It is read as untrusted
 * (people edit this folder by hand): anything of the wrong shape is dropped.
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { lenientList, literal, maybe, num, obj, record, refine, str, unknown } from "@dashios/schema";
import { writeAtomic } from "../../fs/index.ts";
import type { NoteOrder, Orders } from "../types.ts";

export const SIDECAR_FILE = ".dashi-notes.json";

export interface TrashEntry {
  /** The note id it had before it was deleted. */
  from: string;
  /** When it was deleted (ms since the epoch). */
  at: number;
}

export interface Sidecar {
  version: 1;
  /** Note ids. */
  pinned: string[];
  /** By file name inside Recently Deleted. */
  trash: Record<string, TrashEntry>;
  orders: Orders;
}

export const emptySidecar = (): Sidecar => ({ version: 1, pinned: [], trash: {}, orders: { folders: {} } });

const LOOSE = { strict: false } as const;

/** The note ids in Pinned: text under 600 characters; any other entry is dropped. */
const PinnedIds = lenientList(refine(str(), (id) => (id.length < 600 ? null : "a note id is too long")));

/** One Recently Deleted entry: where it was and when it was deleted; an entry without both is dropped. */
const TrashEntry = obj({ from: str(), at: num() }, LOOSE);

const Order = literal("edited", "created", "title");

/** The places' orders, each one that is not a known order dropped. */
function parseOrders(value: unknown): Orders {
  const fields = maybe(obj({ all: unknown(), folders: unknown() }, LOOSE), value);
  const all = maybe(Order, fields?.all);
  const folders: Record<string, NoteOrder> = {};
  for (const [name, order] of Object.entries(maybe(record(unknown()), fields?.folders) ?? {})) {
    const parsed = maybe(Order, order);
    if (parsed) folders[name] = parsed;
  }
  return all ? { all, folders } : { folders };
}

/** `value` as a sidecar, keeping only what is well formed. */
export function parseSidecar(value: unknown): Sidecar {
  const out = emptySidecar();
  const fields = maybe(obj({ pinned: unknown(), trash: unknown(), orders: unknown() }, LOOSE), value);
  if (!fields) return out;
  out.pinned = [...new Set(maybe(PinnedIds, fields.pinned) ?? [])];
  for (const [file, entry] of Object.entries(maybe(record(unknown()), fields.trash) ?? {})) {
    const parsed = maybe(TrashEntry, entry);
    if (parsed) out.trash[file] = parsed;
  }
  out.orders = parseOrders(fields.orders);
  return out;
}

export function readSidecar(root: string): Sidecar {
  const path = join(root, SIDECAR_FILE);
  if (!existsSync(path)) return emptySidecar();
  try {
    return parseSidecar(JSON.parse(readFileSync(path, "utf8")));
  } catch {
    return emptySidecar();
  }
}

export function writeSidecar(root: string, sidecar: Sidecar): void {
  writeAtomic(join(root, SIDECAR_FILE), `${JSON.stringify(sidecar, null, 2)}\n`);
}

/** Reads the sidecar, lets `change` edit it, and writes it back. */
export function updateSidecar(root: string, change: (sidecar: Sidecar) => void): void {
  const sidecar = readSidecar(root);
  change(sidecar);
  writeSidecar(root, sidecar);
}
