/** What the store hands the app (and the agents). */

/** Larger files are not notes; they are left alone. */
export const MAX_NOTE_BYTES = 4 * 1024 * 1024;

export interface Note {
  /** "Folder/Title.md", or "Title.md" in the default folder: the path under the notes root. */
  id: string;
  /** "" is the default folder (the notes directly in the root). */
  folder: string;
  title: string;
  body: string;
  /** The first line is written as "# Title". */
  heading: boolean;
  /** Last modified, ms since the epoch. */
  modified: number;
  created: number;
  pinned: boolean;
}

export interface DeletedNote {
  /** The file name inside Recently Deleted. */
  id: string;
  title: string;
  body: string;
  heading: boolean;
  modified: number;
  /** The id it had, so it can go back. */
  from: string;
  deletedAt: number;
}

export interface Snapshot {
  notes: Note[];
  /** Folder names, sorted; without the default folder. */
  folders: string[];
  deleted: DeletedNote[];
}

/** How a place lists its notes, pinned ones first in each (Sort By). */
export type NoteOrder = "edited" | "created" | "title";

/** Each place's Sort By: All Notes', and each folder's by name ("" the default folder). */
export interface Orders {
  all?: NoteOrder;
  folders: Record<string, NoteOrder>;
}

/** Why the store refused something the person or an agent asked for. */
export class NotesError extends Error {}
