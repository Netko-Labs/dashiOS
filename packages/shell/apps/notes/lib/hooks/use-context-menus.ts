/**
 * Opening the right-click menus (context-menus.ts) where they were asked
 * for, with what each row does in this window: a note in the list (it is
 * opened, as a click would), a folder, All Notes or the list's empty space,
 * Recently Deleted, and the note's text, whose link or checklist item under
 * the pointer puts its rows first.
 */

import { join } from "node:path";
import { MENU_SEPARATOR, type MenuEntry } from "@dashios/ui";
import { orderOf, untitled } from "../../../../src/shared/notes/index.ts";
import { checkRows, deletedMenu, folderMenu, linkRows, noteMenu, placeMenu, sidebarMenu, textMenu, trashMenu } from "../context-menus.ts";
import { placeOf } from "../filing.ts";
import type { Row, Source } from "../list.ts";
import type { NotesModel } from "../model.ts";
import { type NoteClipboard, noteClipboard, noteMarkdown } from "../note-clipboard.ts";
import { asItReads, targetAt } from "../reading.ts";
import type { NotesHost } from "../views/content.tsx";
import type { Focus } from "./use-focus.ts";
import type { NoteActions } from "./use-note-actions.ts";
import type { NotesData } from "./use-notes-data.ts";
import type { Overlays } from "./use-overlays.ts";

export interface ContextMenus {
  openRow(row: Row, x: number, y: number): void;
  openFolder(name: string, x: number, y: number): void;
  /** All Notes or Recently Deleted in the sidebar (`target` its row), or the list's empty space (`place` the open source). */
  openPlace(place: Source, x: number, y: number, target?: string): void;
  /** The sidebar's empty space, or its New folder row (`target`). */
  openSidebar(x: number, y: number, target?: string): void;
  /** The note's text: `at` is the source offset under the pointer (null: a host that doesn't say, so the caret's). */
  openText(at: number | null, x: number, y: number): void;
}

interface Parts {
  model: NotesModel;
  host: NotesHost;
  data: NotesData;
  overlays: Overlays;
  focus: Focus;
  actions: NoteActions;
}

/** The text's rows, after a link's or a checklist item's at `at`. */
function textEntries({ model, host, data, focus, actions }: Parts, clip: NoteClipboard, at: number | null): MenuEntry[] {
  const { draft, selection } = data.state;
  const target = draft ? targetAt(draft.body, at ?? selection.start) : null;
  const undo = model.undoState();
  const first: MenuEntry[] = [];
  const link = target?.link;
  if (link) {
    first.push(
      ...linkRows({
        open: () => host.openLink(link.url),
        copy: () => clip.write(link.url),
        // The address selected in the note, its source showing, to type over.
        edit: () => {
          model.setSelection(link.address);
          focus.focusBody();
        },
      }),
      MENU_SEPARATOR,
    );
  }
  const check = target?.check;
  if (check) first.push(...checkRows(check.done, { toggle: () => model.toggleCheck(check.line) }), MENU_SEPARATOR);
  const field = (command: "selectAll"): void => focus.bodyInput.current?.edit(command);
  return [
    ...first,
    ...textMenu(
      { canUndo: undo.canUndo && !undo.busy, canRedo: undo.canRedo && !undo.busy, selected: selection.start !== selection.end },
      {
        undo: () => void model.undoStep("undo"),
        redo: () => void model.undoStep("redo"),
        cut: clip.cut,
        copy: clip.copy,
        paste: clip.paste,
        selectAll: () => field("selectAll"),
        copyMarkdown: clip.copyMarkdown,
        format: actions.format,
        find: () => {
          model.setEditing(false);
          focus.search();
        },
      },
    ),
  ];
}

export function useContextMenus(parts: Parts): ContextMenus {
  const { model, host, data, overlays } = parts;
  const { state } = data;
  const { setMenu, setSheet } = overlays;
  const root = model.store.root;
  const clip = noteClipboard(model, (command) => parts.focus.bodyInput.current?.edit(command));
  const show = (path: string, folder: boolean): void => host.showInFiles?.(path, folder);

  const openRow = (row: Row, x: number, y: number): void => {
    model.select(row.id);
    const items = row.deleted
      ? deletedMenu(state.folders, {
          restore: () => model.restoreSelected(),
          restoreTo: (folder) => model.restoreTo(row.id, folder),
          copy: () => clip.write(`${untitled(row.title)}\n\n${asItReads(row.body)}`),
          purge: () => setSheet({ kind: "purge", id: row.id, title: row.title }),
        })
      : noteMenu(row, state.folders, {
          pin: () => model.togglePin(row.id),
          duplicate: () => model.duplicate(row.id),
          moveTo: (folder) => model.moveTo(folder, row.id),
          newFolder: () => setSheet({ kind: "new-folder", move: row.id }),
          copyMarkdown: () => clip.write(noteMarkdown(model.getSnapshot(), row.id)),
          showInFiles: () => show(join(root, row.id), false),
          trash: () => model.trashSelected(),
        });
    setMenu({ x, y, items, target: `note:${row.id}` });
  };

  const openFolder = (name: string, x: number, y: number): void => {
    const path = name === "" ? root : join(root, name);
    const items = folderMenu(name, {
      newNote: () => model.newNote(name),
      rename: () => setSheet({ kind: "rename-folder", name }),
      showInFiles: () => show(path, true),
      copyPath: () => clip.write(path),
      remove: () => setSheet({ kind: "delete-folder", name, count: data.counts.byFolder.get(name) ?? 0 }),
    });
    setMenu({ x, y, items, target: `folder:${name}` });
  };

  const openPlace = (place: Source, x: number, y: number, target?: string): void => {
    const at = placeOf(place);
    const aimed = target === undefined ? {} : { target };
    if (at === null) {
      const ids = state.deleted.map((note) => note.id);
      return setMenu({ x, y, items: trashMenu(ids.length, { emptyTrash: () => setSheet({ kind: "empty-trash", ids }) }), ...aimed });
    }
    // A search lists its best matches first: Sort By has no say there.
    const order = data.searchingNow ? null : orderOf(state.orders, at);
    const items = placeMenu(order, {
      // All Notes' New Note shows it there; the list's own, in the place it lists.
      newNote: () => {
        if (at.kind === "all" && state.source.kind !== "all") model.setSource({ kind: "all" });
        model.newNote();
      },
      newFolder: () => setSheet({ kind: "new-folder" }),
      sortBy: (next) => model.setOrder(next, at),
    });
    setMenu({ x, y, items, ...aimed });
  };

  // New Note makes it where the menu bar's would; from Recently Deleted, All Notes shows it (model.newNote).
  const openSidebar = (x: number, y: number, target?: string): void => {
    const items = sidebarMenu({ newNote: () => model.newNote(), newFolder: () => setSheet({ kind: "new-folder" }) });
    setMenu({ x, y, items, ...(target === undefined ? {} : { target }) });
  };

  const openText = (at: number | null, x: number, y: number): void => {
    if (!state.draft || data.inTrash) return;
    setMenu({ x, y, items: textEntries(parts, clip, at) });
  };

  return { openRow, openFolder, openPlace, openSidebar, openText };
}
