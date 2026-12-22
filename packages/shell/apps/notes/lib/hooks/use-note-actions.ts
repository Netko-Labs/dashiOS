/**
 * What the person does to the open note from the window: a format command
 * (which hands it the keyboard), and the toolbar's Move menu's folders
 * (the right-click menus are use-context-menus.ts).
 */

import type { MenuItem } from "@dashios/ui";
import { DEFAULT_FOLDER_NAME } from "../../../../src/shared/notes/index.ts";
import type { FormatCommand } from "../formats.ts";
import type { NotesModel } from "../model.ts";
import type { NotesData } from "./use-notes-data.ts";

export interface NoteActions {
  format: (command: FormatCommand) => void;
  /** The "Move to" items for a note (the selected one when `id` is null), the folder it is in ticked. */
  moveItems: (id: string | null, current: string) => MenuItem[];
}

export function useNoteActions({ model, data, focusBody }: { model: NotesModel; data: NotesData; focusBody: () => void }): NoteActions {
  const { state, inTrash } = data;

  // A format command acts on the note and hands it the keyboard, the caret where the command left it.
  const format = (command: FormatCommand): void => {
    if (!state.draft || inTrash) return;
    model.format(command);
    focusBody();
  };

  const moveItems = (id: string | null, current: string): MenuItem[] =>
    [{ name: "", label: DEFAULT_FOLDER_NAME }, ...state.folders.map((name) => ({ name, label: name }))].map((folder) => ({
      label: `Move to ${folder.label}`,
      // Where the note is: ticked, and not a place to move it to, so the menu never opens lit on it.
      checked: folder.name === current,
      disabled: folder.name === current,
      onPress: () => model.moveTo(folder.name, id),
    }));

  return { format, moveItems };
}
