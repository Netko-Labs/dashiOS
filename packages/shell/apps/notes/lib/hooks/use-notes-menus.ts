/**
 * The window's menu bar menus (menus.ts), every command with its ❖ chord,
 * and what each does here. Edit › Undo and Redo: the typing first, then a
 * deleted note (model.undoState); both stacks are watched.
 */

import { useUndo } from "@dashios/ui";
import { useAppMenus } from "../../../kit/index.ts";
import { notesMenus } from "../menus.ts";
import type { NotesModel } from "../model.ts";
import { type FieldCommand, noteClipboard } from "../note-clipboard.ts";
import type { Focus } from "./use-focus.ts";
import type { NoteActions } from "./use-note-actions.ts";
import type { NotesData } from "./use-notes-data.ts";
import type { Overlays } from "./use-overlays.ts";

/** Edit's rows typed into the field with the keyboard, as its own keys (D244). */
const KEYSTROKES: Record<FieldCommand, string> = { cut: "ctrl-x", copy: "ctrl-c", paste: "ctrl-v", selectAll: "ctrl-a" };

export function useNotesMenus({
  model,
  data,
  overlays,
  focus,
  actions,
  press,
  typing,
}: {
  model: NotesModel;
  data: NotesData;
  overlays: Overlays;
  focus: Focus;
  actions: NoteActions;
  /** Sends a key to the field with the keyboard ("ctrl-c"): Edit's Cut, Copy, Paste and Select All. */
  press: (keystroke: string) => void;
  /** Whether a field has the keyboard. */
  typing?: () => boolean;
}): void {
  const { state, row, inTrash, openNote } = data;
  const { setSheet } = overlays;
  const folderCount = (name: string): number => state.notes.filter((note) => note.folder === name).length;
  useUndo(model.undo);
  useUndo(model.textUndo);
  const { menus, run } = notesMenus({
    folders: state.folders,
    source: state.source,
    hasNote: row !== null && !inTrash,
    hasDeleted: row !== null && inTrash,
    pinned: openNote?.pinned ?? false,
    noteFolder: openNote?.folder ?? "",
    anyDeleted: state.deleted.length > 0,
    hasSelection: state.draft !== null && state.selection.start !== state.selection.end,
    hasMatches: data.hasMatches,
    undo: model.undoState(),
    actions: {
      newNote: () => model.newNote(),
      newFolder: () => setSheet({ kind: "new-folder" }),
      renameFolder: (name) => setSheet({ kind: "rename-folder", name }),
      deleteFolder: (name) => setSheet({ kind: "delete-folder", name, count: folderCount(name) }),
      // ❖⌫ in a field deletes to the line's start (KB-6), as the compositor writes it for a field; elsewhere it deletes the note.
      deleteNote: () => {
        if (!typing?.()) return model.trashSelected();
        press("shift-home");
        press("backspace");
      },
      restore: () => model.restoreSelected(),
      purge: () => row && setSheet({ kind: "purge", id: row.id, title: row.title }),
      emptyTrash: () => setSheet({ kind: "empty-trash", ids: state.deleted.map((note) => note.id) }),
      pin: () => model.togglePin(),
      moveTo: (folder) => model.moveTo(folder),
      format: actions.format,
      show: (source) => model.setSource(source),
      undo: () => void model.undoStep("undo"),
      redo: () => void model.undoStep("redo"),
      ...noteClipboard(model, (command) => press(KEYSTROKES[command])),
      selectAll: () => press("ctrl-a"),
      find: () => {
        model.setEditing(false);
        focus.search();
      },
      findNext: (step) => {
        if (model.findNext(step)) focus.focusBody();
      },
    },
  });
  useAppMenus(menus, run);
}
