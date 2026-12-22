/**
 * Files' menus in Dashi's menu bar (the kit's useAppMenus): File, Edit, View,
 * and Go. What can be chosen follows the selection and where the window is.
 * The ❖ shortcuts are real: the shell matches a chord against the enabled rows
 * (app-menus/shortcut.ts). Enclosing Folder (❖↑) has none: the keymap turns it
 * into Ctrl+Home, which the window's keys take (keys.ts). ❖⌫ reaches Move to
 * Trash because the keymap offers it to the app's rows first (`app-erase`).
 */

import { type UndoState, undoMenuItems } from "@dashios/ui";
import type { WindowActions } from "../../../src/shared/file-browser/context.ts";
import { favorites } from "../../../src/shared/file-browser/location.ts";
import type { Operations } from "../../../src/shared/file-browser/operations.ts";
import type { FilesStore } from "../../../src/shared/file-browser/store.ts";
import type { FilesState } from "../../../src/shared/file-browser/store-state.ts";
import { mayOpen } from "../../../src/shared/files/index.ts";
import type { MenuSpec } from "../../kit/index.ts";
import { KEYS } from "./shortcuts.ts";

const SEPARATOR = { type: "separator" } as const;
const SORTS = [
  ["name", "Name"],
  ["modified", "Date Modified"],
  ["size", "Size"],
  ["kind", "Kind"],
] as const;

export function menuSpecs(state: FilesState, store: FilesStore, ops: Operations, undo: UndoState = ops.undo.state): MenuSpec[] {
  const selected = store.selectedItems();
  const one = selected.length === 1;
  const any = selected.length > 0;
  const trash = state.location.kind === "trash";
  const writable = ops.writable;
  const places = favorites(store.env.dirs, store.env.home);
  return [
    {
      id: "file",
      items: [
        { id: "new-folder", shortcut: KEYS.newFolder, label: "New Folder", enabled: writable },
        { id: "open", shortcut: KEYS.open, label: "Open", enabled: any && selected.every((item) => mayOpen(item).ok) },
        { id: "open-with", label: "Open With…", enabled: one && selected[0]?.kind === "file" },
        ...(state.found !== null || state.location.kind === "recents" ? [{ id: "reveal", label: "Show in Folder", enabled: one }] : []),
        { id: "info", shortcut: KEYS.info, label: "Details", enabled: one },
        SEPARATOR,
        ...(trash
          ? [
              { id: "put-back", label: "Put Back", enabled: any },
              { id: "delete-now", label: "Delete Immediately…", enabled: any, destructive: true },
              { id: "empty-trash", label: "Empty Trash…", enabled: state.items.length > 0, destructive: true },
            ]
          : [
              { id: "rename", label: "Rename", enabled: one && (writable || state.found !== null || state.location.kind === "recents") },
              { id: "duplicate", shortcut: KEYS.duplicate, label: "Duplicate", enabled: any && writable },
              ...(ops.canCompress ? [{ id: "compress", label: "Make archive", enabled: any }] : []),
              SEPARATOR,
              { id: "trash", shortcut: KEYS.trash, label: "Move to Trash", enabled: any, destructive: true },
            ]),
      ],
    },
    {
      id: "edit",
      items: [
        ...undoMenuItems(undo),
        SEPARATOR,
        { id: "cut", shortcut: KEYS.cut, label: "Cut", enabled: any && !trash },
        { id: "copy", shortcut: KEYS.copy, label: "Copy", enabled: any },
        { id: "paste", shortcut: KEYS.paste, label: "Paste", enabled: writable },
        SEPARATOR,
        { id: "select-all", shortcut: KEYS.selectAll, label: "Select All", enabled: true },
        SEPARATOR,
        { id: "find", shortcut: KEYS.find, label: "Find" },
      ],
    },
    {
      id: "view",
      items: [
        { id: "view-icons", shortcut: KEYS.viewIcons, label: "as Icons", checked: state.view === "icons" },
        { id: "view-list", shortcut: KEYS.viewList, label: "as List", checked: state.view === "list" },
        SEPARATOR,
        { id: "hidden", shortcut: KEYS.hidden, label: "Show Hidden Files", checked: state.showHidden },
        SEPARATOR,
        // The tick is on the sort in force: none in Recents' and the Trash's own order (newest first).
        ...SORTS.map(([key, title]) => ({ id: `sort-${key}`, label: `Sort by ${title}`, checked: store.effectiveSort()?.key === key })),
        { id: "sort-reverse", label: "Reverse Order", checked: !(store.effectiveSort() ?? state.sort).ascending },
        SEPARATOR,
        { id: "refresh", shortcut: KEYS.refresh, label: "Refresh" },
      ],
    },
    {
      id: "go",
      title: "Go",
      items: [
        { id: "back", shortcut: KEYS.back, label: "Back", enabled: state.canBack },
        { id: "forward", shortcut: KEYS.forward, label: "Forward", enabled: state.canForward },
        { id: "up", label: "Enclosing Folder", enabled: state.location.kind !== "folder" || state.location.path !== "/" },
        SEPARATOR,
        ...places.map((place) => ({ id: `go:${place.id}`, label: place.name })),
        { id: "go-trash", label: "Trash" },
        SEPARATOR,
        { id: "go-folder", shortcut: KEYS.goToFolder, label: "Go to Folder…" },
      ],
    },
  ];
}

const state = (store: FilesStore): FilesState => store.getSnapshot();

/** What a chosen menu item does. Unknown ids are ignored: the shell hands back only ids that were published, but an id is still untrusted text. */
export function chooseMenu(id: string, store: FilesStore, ops: Operations, actions: WindowActions): void {
  const selected = store.selectedItems();
  const first = selected[0];
  switch (id) {
    case "new-folder":
      return actions.newFolder();
    case "open":
      return store.openSelection();
    case "open-with":
      return first && actions.openWith(first.path);
    case "info":
      return first && actions.info(first.path);
    case "reveal":
      return first && store.reveal(first);
    case "rename":
      return first && actions.rename(first.path);
    case "duplicate":
      return void ops.duplicateSelection();
    case "compress":
      return void ops.compress();
    case "trash":
      return void ops.trash();
    case "put-back":
      return void ops.putBack();
    case "delete-now":
      return actions.confirmDelete(selected.map((item) => item.path));
    case "empty-trash":
      return actions.confirmEmptyTrash();
    case "undo":
      return void ops.undoStep("undo");
    case "redo":
      return void ops.undoStep("redo");
    case "cut":
      return ops.cut();
    case "copy":
      return ops.copy();
    case "paste":
      return void ops.paste();
    case "select-all":
      return store.selectAll();
    case "view-icons":
      return store.setView("icons");
    case "view-list":
      return store.setView("list");
    case "hidden":
      return store.toggleHidden();
    case "refresh":
      return store.reload();
    case "sort-reverse":
      return store.reverseSort();
    case "back":
      return store.goBack();
    case "forward":
      return store.goForward();
    case "up":
      return store.goUp();
    case "go-trash":
      return store.go({ kind: "trash" });
    case "go-folder":
      return actions.goToFolder();
    case "find":
      return actions.find();
    default:
      break;
  }
  if (id.startsWith("sort-")) {
    const key = id.slice("sort-".length);
    // A new column starts the way it reads best; the same one keeps its direction (Reverse Order turns it).
    if (SORTS.some(([name]) => name === key))
      store.setSort({ key, ascending: key === state(store).sort.key ? state(store).sort.ascending : key === "name" || key === "kind" });
    return;
  }
  if (id.startsWith("go:")) {
    const place = favorites(store.env.dirs, store.env.home).find((each) => each.id === id.slice(3));
    if (place) store.go(place.location);
  }
}
