/**
 * Where notes are kept: moving one to a folder, a copy of one, a deleted
 * note put back (where it was, or where the person says), folders made and
 * renamed, each place's Sort By, and Recently Deleted emptied of the notes
 * its question counted. Moving a note and renaming a folder go on Edit ›
 * Undo, as deleting a note does (model.ts).
 */

import { type NoteOrder, type OrderPlace, setNoteOrder, untitled } from "../../../src/shared/notes/index.ts";
import { neighbor, type Source } from "./list.ts";
import { NotesSaving } from "./saving.ts";

/** The place a source keeps its Sort By in; none for Recently Deleted. */
export const placeOf = (source: Source): OrderPlace | null => (source.kind === "trash" ? null : source);

export abstract class NotesFiling extends NotesSaving {
  /** Opens a note (null closes the editor). */
  abstract select(id: string | null, options?: { focusTitle?: boolean }): void;

  /** Moves a note to `folder` ("" the default one); Undo moves it back. */
  moveTo(folder: string, id: string | null = this.state.selected): void {
    const target = this.settle(id);
    if (!target || this.isDeleted()) return;
    const from = this.state.notes.find((note) => note.id === target)?.folder;
    if (from === undefined || from === folder) return;
    let at = this.relocate(target, folder);
    if (at === null) return;
    this.undo.push({
      name: "Move Note",
      undo: () => {
        at = this.relocate(at ?? target, from) ?? at;
      },
      do: () => {
        at = this.relocate(at ?? target, folder) ?? at;
      },
    });
  }

  /** A copy of a note beside it, "<title> copy", opened. */
  duplicate(id: string | null = this.state.selected): void {
    const target = this.settle(id);
    const note = this.state.notes.find((each) => each.id === target);
    if (!note || this.isDeleted()) return;
    const copy = this.attempt(() => this.store.create({ folder: note.folder, title: `${untitled(note.title)} copy`, body: note.body }));
    if (!copy) return;
    this.refresh();
    this.select(copy.id);
  }

  /** Puts the deleted note `file` back in `folder` ("" the default one), not where it was. */
  restoreTo(file: string, folder: string): void {
    if (!this.isDeleted()) return;
    this.drop(file, () => this.store.restore(file, folder));
  }

  /** Deletes for good the notes the question counted that are still there; one deleted since stays. */
  emptyTrash(ids: readonly string[]): void {
    this.refresh();
    const here = new Set(this.state.deleted.map((note) => note.id));
    this.attempt(() => {
      for (const id of ids) if (here.has(id)) this.store.purge(id);
    });
    this.refresh();
    this.set({ selected: null, draft: null });
    this.select(this.rows()[0]?.id ?? null);
  }

  /** Sort By for `place` (All Notes, a folder), the open one when none is named; Recently Deleted keeps its own. */
  setOrder(order: NoteOrder, place: OrderPlace | null = placeOf(this.state.source)): void {
    if (place === null) return;
    this.attempt(() => setNoteOrder(this.store.root, place, order));
    this.refresh();
  }

  createFolder(name: string): string | null {
    return this.attempt(() => {
      const made = this.store.createFolder(name);
      this.refresh();
      return made;
    });
  }

  /** Renames a folder; Undo gives it its name back. */
  renameFolder(from: string, name: string): void {
    let now = this.rename(from, name);
    if (now === null || now === from) return;
    this.undo.push({
      name: "Rename Folder",
      undo: () => {
        now = this.rename(now ?? from, from) ?? now;
      },
      do: () => {
        now = this.rename(now ?? from, name) ?? now;
      },
    });
  }

  /** Moves note `id` to `folder`, the open note following it; its new id, or null when it failed (the window says why). */
  private relocate(id: string, folder: string): string | null {
    const wasOpen = id === this.state.selected;
    return this.attempt(() => {
      const next = this.store.move(id, folder);
      this.refresh();
      if (wasOpen) this.set({ selected: next });
      return next;
    });
  }

  /** Renames folder `from`, the open folder and note following it; the name it got, or null. */
  private rename(from: string, name: string): string | null {
    this.flush();
    return this.attempt(() => {
      const to = this.store.renameFolder(from, name);
      const { source, selected } = this.state;
      this.refresh();
      const moved = selected?.startsWith(`${from}/`) ? `${to}/${selected.slice(from.length + 1)}` : selected;
      this.set({ source: source.kind === "folder" && source.name === from ? { kind: "folder", name: to } : source, selected: moved });
      return to;
    });
  }

  /** Runs a store change that takes the open note out of the list, and moves on to its neighbor. */
  protected drop(id: string, action: () => unknown): void {
    const after = neighbor(this.rows(), id);
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.attempt(action) === null) return;
    this.refresh();
    this.set({ selected: null, draft: null });
    this.select(after === id ? null : after);
  }
}
