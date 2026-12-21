import { expect, test } from "bun:test";
import { isSeparator, isSubmenu, type MenuEntry } from "@dashios/ui";
import { checkRows, deletedMenu, folderMenu, linkRows, noteMenu, placeMenu, textMenu, trashMenu } from "../apps/notes/lib/context-menus.ts";
import { asItReads, targetAt } from "../apps/notes/lib/reading.ts";

// Notes' right-click menus as the approved mockup draws them (v10 menus, 11 a to g): rows, order, words,
// chords, lines, ticks and dimmed rows; and every row runs what it says.

/** A menu as the mockup lists it: "-" a line, "▸" a submenu (its rows after "›"), "✓" ticked, "(dim)", "!" red. */
function drawn(entries: readonly MenuEntry[]): string[] {
  return entries.map((entry) => {
    if (isSeparator(entry)) return "-";
    const marks = [entry.checked ? "✓" : "", entry.disabled ? "(dim)" : "", entry.destructive ? "!" : ""].join("");
    const keys = entry.keys ? ` ${entry.keys}` : "";
    const child = isSubmenu(entry) ? ` ▸ › ${drawn(entry.items).join(" | ")}` : "";
    return `${entry.label}${keys}${marks ? ` ${marks}` : ""}${child}`;
  });
}

/** Presses every enabled row, children included; what they said, in order. */
function runAll(entries: readonly MenuEntry[]): void {
  for (const entry of entries) {
    if (isSeparator(entry) || entry.disabled) continue;
    if (isSubmenu(entry)) runAll(entry.items);
    else entry.onPress();
  }
}

const heard: string[] = [];
const say =
  (what: string) =>
  (...args: unknown[]): void => {
    heard.push(args.length > 0 ? `${what}:${args.join(",")}` : what);
  };

test("a · a note: Pin, Duplicate, Move to ▸ with the current folder ticked and dimmed, Copy as Markdown, Show in Files, Delete", () => {
  heard.length = 0;
  const menu = noteMenu({ pinned: false, folder: "Trips" }, ["Recipes", "Trips", "Work"], {
    pin: say("pin"),
    duplicate: say("duplicate"),
    moveTo: say("move"),
    newFolder: say("new-folder"),
    copyMarkdown: say("markdown"),
    showInFiles: say("files"),
    trash: say("trash"),
  });
  expect(drawn(menu)).toEqual([
    "Pin Note",
    "Duplicate",
    "Move to ▸ › Notes | Recipes | Trips ✓(dim) | Work | - | New Folder…",
    "-",
    "Copy as Markdown",
    "Show in Files",
    "-",
    "Delete ❖⌫ !",
  ]);
  runAll(menu);
  expect(heard).toEqual(["pin", "duplicate", "move:", "move:Recipes", "move:Work", "new-folder", "markdown", "files", "trash"]);
  expect(
    drawn(
      noteMenu({ pinned: true, folder: "" }, [], { pin() {}, duplicate() {}, moveTo() {}, newFolder() {}, copyMarkdown() {}, showInFiles() {}, trash() {} }),
    )[0],
  ).toBe("Unpin Note");
});

test("b · a deleted note: Restore, Restore to ▸, Copy, Delete Forever…", () => {
  heard.length = 0;
  const menu = deletedMenu(["Work"], { restore: say("restore"), restoreTo: say("to"), copy: say("copy"), purge: say("purge") });
  expect(drawn(menu)).toEqual(["Restore", "Restore to ▸ › Notes | Work", "-", "Copy", "-", "Delete Forever… !"]);
  runAll(menu);
  expect(heard).toEqual(["restore", "to:", "to:Work", "copy", "purge"]);
});

test("c · a folder: New Note Here, Rename Folder…, Show in Files, Copy Path, Delete Folder…; the default folder's own two dimmed", () => {
  heard.length = 0;
  const act = { newNote: say("new"), rename: say("rename"), showInFiles: say("files"), copyPath: say("path"), remove: say("remove") };
  const menu = folderMenu("Recipes", act);
  expect(drawn(menu)).toEqual(["New Note Here", "-", "Rename Folder…", "Show in Files", "Copy Path", "-", "Delete Folder… !"]);
  runAll(menu);
  expect(heard).toEqual(["new", "rename", "files", "path", "remove"]);
  expect(drawn(folderMenu("", act))).toEqual(["New Note Here", "-", "Rename Folder… (dim)", "Show in Files", "Copy Path", "-", "Delete Folder… (dim)!"]);
});

test("d · All Notes and the list's empty space: New Note, New Folder…, Sort By ▸ with the place's order ticked", () => {
  heard.length = 0;
  const menu = placeMenu("edited", { newNote: say("note"), newFolder: say("folder"), sortBy: say("sort") });
  expect(drawn(menu)).toEqual(["New Note ❖N", "New Folder… ⇧❖N", "-", "Sort By ▸ › Date Edited ✓ | Date Created | Title"]);
  runAll(menu);
  expect(heard).toEqual(["note", "folder", "sort:edited", "sort:created", "sort:title"]);
  // A search lists its best matches first: Sort By is dimmed there.
  expect(drawn(placeMenu(null, { newNote() {}, newFolder() {}, sortBy() {} }))[3]).toStartWith("Sort By (dim)");
});

test("e · Recently Deleted: Delete All Recently Deleted…, dimmed when there is nothing to delete", () => {
  heard.length = 0;
  expect(drawn(trashMenu(2, { emptyTrash: say("empty") }))).toEqual(["Delete All Recently Deleted… !"]);
  runAll(trashMenu(2, { emptyTrash: say("empty") }));
  expect(heard).toEqual(["empty"]);
  expect(drawn(trashMenu(0, { emptyTrash() {} }))).toEqual(["Delete All Recently Deleted… (dim)!"]);
});

test("f · the text: Undo, Redo, Cut, Copy, Paste, Select All, Copy as Markdown, Format ▸ in Format's names, Find", () => {
  heard.length = 0;
  const act = {
    undo: say("undo"),
    redo: say("redo"),
    cut: say("cut"),
    copy: say("copy"),
    paste: say("paste"),
    selectAll: say("all"),
    copyMarkdown: say("markdown"),
    format: say("format"),
    find: say("find"),
  };
  const menu = textMenu({ canUndo: true, canRedo: true, selected: true }, act);
  expect(drawn(menu)).toEqual([
    "Undo ❖Z",
    "Redo ⇧❖Z",
    "-",
    "Cut ❖X",
    "Copy ❖C",
    "Paste ❖V",
    "Select All ❖A",
    "-",
    "Copy as Markdown",
    "-",
    "Format ▸ › Bold ❖B | Italic ❖I | Link ❖K | - | Heading 1 ❖1 | Heading 2 ❖2 | Body Text ❖0 | - | Checklist ⇧❖L",
    "-",
    "Find ❖F",
  ]);
  runAll(menu);
  expect(heard).toEqual([
    "undo",
    "redo",
    "cut",
    "copy",
    "paste",
    "all",
    "markdown",
    "format:bold",
    "format:italic",
    "format:link",
    "format:heading1",
    "format:heading2",
    "format:body",
    "format:checklist",
    "find",
  ]);
  // Nothing selected, nothing to take back: Cut, Copy, Undo and Redo are dimmed.
  expect(drawn(textMenu({ canUndo: false, canRedo: false, selected: false }, act)).filter((row) => row.includes("(dim)"))).toEqual([
    "Undo ❖Z (dim)",
    "Redo ⇧❖Z (dim)",
    "Cut ❖X (dim)",
    "Copy ❖C (dim)",
  ]);
});

test("g · a link: Open Link, Copy Link, Edit Link; a checklist item: Mark as Done ⇧❖U, ticked when done", () => {
  heard.length = 0;
  const link = linkRows({ open: say("open"), copy: say("copy"), edit: say("edit") });
  expect(drawn(link)).toEqual(["Open Link", "Copy Link", "-", "Edit Link"]);
  runAll(link);
  expect(drawn(checkRows(false, { toggle: say("tick") }))).toEqual(["Mark as Done ⇧❖U"]);
  expect(drawn(checkRows(true, { toggle() {} }))).toEqual(["Mark as Done ⇧❖U ✓"]);
  runAll(checkRows(false, { toggle: say("tick") }));
  expect(heard).toEqual(["open", "copy", "edit", "tick"]);
});

test("Copy gives the words as they read; a table and a rule as typed", () => {
  const body = "## Plan\nFlights on **Friday**, see [the map](https://carris.pt).\n- [ ] Book the tour\n- eggs\n\n| a | b |\n| - | - |\n---";
  expect(asItReads(body)).toBe("Plan\nFlights on Friday, see the map.\n□ Book the tour\n• eggs\n\n| a | b |\n| - | - |\n---");
  const start = body.indexOf("**Friday**");
  expect(asItReads(body, { start, end: start + "**Friday**".length })).toBe("Friday");
});

test("a place in the text is on a link (its address, to type over) or in a checklist item", () => {
  const body = "Tram times on [the map](https://carris.pt) today.\n- [x] Pack the charger\nhttps://dashi.dev here";
  const words = body.indexOf("the map") + 2;
  expect(targetAt(body, words)).toEqual({
    link: { url: "https://carris.pt", address: { start: body.indexOf("https://carris.pt"), end: body.indexOf("https://carris.pt") + 17 } },
    check: null,
  });
  expect(targetAt(body, body.indexOf("charger"))).toEqual({ link: null, check: { line: 1, done: true } });
  const bare = body.indexOf("dashi.dev");
  expect(targetAt(body, bare).link).toEqual({ url: "https://dashi.dev", address: { start: bare - 8, end: bare - 8 + 17 } });
  expect(targetAt(body, 2)).toEqual({ link: null, check: null });
});
