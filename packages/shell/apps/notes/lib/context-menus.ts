/**
 * Notes' right-click menus, as the approved mockup draws them (v10 menus,
 * 11 a to g): a note in the list, a deleted note, a folder, All Notes and
 * the list's empty space, Recently Deleted, the note's text, and a link or a
 * checklist item, whose rows come first in the text's menu. Each is built
 * from what it acts on and what each row does; the window opens them
 * (hooks/use-context-menus.ts). Pure.
 */

import { MENU_SEPARATOR, type MenuCommand, type MenuEntry, type MenuSeparator } from "@dashios/ui";
import { DEFAULT_FOLDER_NAME, type NoteOrder } from "../../../src/shared/notes/index.ts";
import type { FormatCommand } from "./formats.ts";
import { formatShortcut, NOTE_KEYS } from "./menus.ts";

const placeLabel = (folder: string): string => (folder === "" ? DEFAULT_FOLDER_NAME : folder);
/** "" (the default folder) and the folders, in the sidebar's order. */
const placesOf = (folders: readonly string[]): string[] => ["", ...folders];
const keyed = (keys: string | undefined): { keys?: string } => (keys === undefined ? {} : { keys });

/** a · A note in the list. */
export function noteMenu(
  note: { pinned: boolean; folder: string },
  folders: readonly string[],
  act: { pin(): void; duplicate(): void; moveTo(folder: string): void; newFolder(): void; copyMarkdown(): void; showInFiles(): void; trash(): void },
): MenuEntry[] {
  // Where the note is stays in the list, ticked and dimmed, as it is today.
  const places: MenuCommand[] = placesOf(folders).map((folder) =>
    folder === note.folder
      ? { label: placeLabel(folder), checked: true, disabled: true, onPress: () => {} }
      : { label: placeLabel(folder), onPress: () => act.moveTo(folder) },
  );
  return [
    { label: note.pinned ? "Unpin Note" : "Pin Note", onPress: act.pin },
    { label: "Duplicate", onPress: act.duplicate },
    { label: "Move to", items: [...places, MENU_SEPARATOR, { label: "New Folder…", onPress: act.newFolder }] },
    MENU_SEPARATOR,
    { label: "Copy as Markdown", onPress: act.copyMarkdown },
    { label: "Show in Files", onPress: act.showInFiles },
    MENU_SEPARATOR,
    { label: "Delete", keys: NOTE_KEYS.deleteNote, destructive: true, onPress: act.trash },
  ];
}

/** b · A note in Recently Deleted. */
export function deletedMenu(folders: readonly string[], act: { restore(): void; restoreTo(folder: string): void; copy(): void; purge(): void }): MenuEntry[] {
  return [
    { label: "Restore", onPress: act.restore },
    { label: "Restore to", items: placesOf(folders).map((folder) => ({ label: placeLabel(folder), onPress: () => act.restoreTo(folder) })) },
    MENU_SEPARATOR,
    { label: "Copy", onPress: act.copy },
    MENU_SEPARATOR,
    { label: "Delete Forever…", destructive: true, onPress: act.purge },
  ];
}

/** c · A folder in the sidebar; the default folder can't be renamed or deleted, so those rows are dimmed. */
export function folderMenu(folder: string, act: { newNote(): void; rename(): void; showInFiles(): void; copyPath(): void; remove(): void }): MenuEntry[] {
  const own = folder !== "";
  return [
    { label: "New Note Here", onPress: act.newNote },
    MENU_SEPARATOR,
    { label: "Rename Folder…", disabled: !own, onPress: act.rename },
    { label: "Show in Files", onPress: act.showInFiles },
    { label: "Copy Path", onPress: act.copyPath },
    MENU_SEPARATOR,
    { label: "Delete Folder…", disabled: !own, destructive: true, onPress: act.remove },
  ];
}

const ORDERS: ReadonlyArray<{ order: NoteOrder; label: string }> = [
  { order: "edited", label: "Date Edited" },
  { order: "created", label: "Date Created" },
  { order: "title", label: "Title" },
];

/** The sidebar's empty space and its New folder row (not drawn; D1796): d's first two rows. */
export function sidebarMenu(act: { newNote(): void; newFolder(): void }): MenuEntry[] {
  return [
    { label: "New Note", keys: NOTE_KEYS.newNote, onPress: act.newNote },
    { label: "New Folder…", keys: NOTE_KEYS.newFolder, onPress: act.newFolder },
  ];
}

/** d · All Notes, and the list's empty space; `order` is null where Sort By has no say (a search, best match first). */
export function placeMenu(order: NoteOrder | null, act: { newNote(): void; newFolder(): void; sortBy(order: NoteOrder): void }): MenuEntry[] {
  return [
    ...sidebarMenu(act),
    MENU_SEPARATOR,
    {
      label: "Sort By",
      disabled: order === null,
      items: ORDERS.map((each) => ({ label: each.label, checked: each.order === order, onPress: () => act.sortBy(each.order) })),
    },
  ];
}

/** e · Recently Deleted in the sidebar (and its list's empty space): dimmed with nothing in it. */
export function trashMenu(count: number, act: { emptyTrash(): void }): MenuEntry[] {
  return [{ label: "Delete All Recently Deleted…", destructive: true, disabled: count === 0, onPress: act.emptyTrash }];
}

/** Format ▸ in the text's menu: Format's own names and chords, in its groups. */
const TEXT_FORMATS: ReadonlyArray<ReadonlyArray<{ command: FormatCommand; label: string }>> = [
  [
    { command: "bold", label: "Bold" },
    { command: "italic", label: "Italic" },
    { command: "link", label: "Link" },
  ],
  [
    { command: "heading1", label: "Heading 1" },
    { command: "heading2", label: "Heading 2" },
    { command: "body", label: "Body Text" },
  ],
  [{ command: "checklist", label: "Checklist" }],
];

export interface TextMenuState {
  canUndo: boolean;
  canRedo: boolean;
  /** Words are selected: Cut and Copy have something to take. */
  selected: boolean;
}

export interface TextActions {
  undo(): void;
  redo(): void;
  cut(): void;
  copy(): void;
  paste(): void;
  selectAll(): void;
  copyMarkdown(): void;
  format(command: FormatCommand): void;
  find(): void;
}

/** f · The note's text. */
export function textMenu(state: TextMenuState, act: TextActions): MenuEntry[] {
  const formats = TEXT_FORMATS.flatMap((group, index): (MenuCommand | MenuSeparator)[] => [
    ...(index > 0 ? [MENU_SEPARATOR] : []),
    ...group.map((row) => ({ label: row.label, ...keyed(formatShortcut(row.command)), onPress: () => act.format(row.command) })),
  ]);
  return [
    { label: "Undo", keys: "❖Z", disabled: !state.canUndo, onPress: act.undo },
    { label: "Redo", keys: "⇧❖Z", disabled: !state.canRedo, onPress: act.redo },
    MENU_SEPARATOR,
    { label: "Cut", keys: "❖X", disabled: !state.selected, onPress: act.cut },
    { label: "Copy", keys: "❖C", disabled: !state.selected, onPress: act.copy },
    { label: "Paste", keys: "❖V", onPress: act.paste },
    { label: "Select All", keys: "❖A", onPress: act.selectAll },
    MENU_SEPARATOR,
    { label: "Copy as Markdown", onPress: act.copyMarkdown },
    MENU_SEPARATOR,
    { label: "Format", items: formats },
    MENU_SEPARATOR,
    { label: "Find", keys: NOTE_KEYS.find, onPress: act.find },
  ];
}

/** g · A link's rows, first in the text's menu. */
export function linkRows(act: { open(): void; copy(): void; edit(): void }): MenuEntry[] {
  return [{ label: "Open Link", onPress: act.open }, { label: "Copy Link", onPress: act.copy }, MENU_SEPARATOR, { label: "Edit Link", onPress: act.edit }];
}

/** g · A checklist item's row, first in the text's menu: ticked when it is done (choosing it then takes the tick back). */
export function checkRows(done: boolean, act: { toggle(): void }): MenuEntry[] {
  return [{ label: "Mark as Done", ...keyed(formatShortcut("tick")), ...(done ? { checked: true } : {}), onPress: act.toggle }];
}
