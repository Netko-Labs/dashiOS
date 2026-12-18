import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NotesModel } from "../apps/notes/lib/model.ts";
import { noteOrders, orderNotes } from "../src/shared/notes/index.ts";
import { NotesStore } from "../src/shared/notes/store.ts";

// What the right-click menus ask of the notes: Duplicate, Restore to, New Note Here, Sort By kept per place,
// Move and folder rename on Undo, and Delete All Recently Deleted… deleting only the notes it counted.

let root = "";
let store: NotesStore;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "dashi-notes-filing-"));
  store = new NotesStore(root);
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const titles = (model: NotesModel): string[] => model.rows().map((row) => row.title);

test("Duplicate makes “<title> copy” in the same folder, and opens it", () => {
  store.createFolder("Trips");
  store.create({ folder: "Trips", title: "Lisbon trip", body: "Flights at 9:40" });
  const model = new NotesModel(store, 60_000);
  model.duplicate("Trips/Lisbon trip.md");
  const { selected, draft } = model.getSnapshot();
  expect(selected).toBe("Trips/Lisbon trip copy.md");
  expect(draft).toEqual({ title: "Lisbon trip copy", body: "Flights at 9:40" });
  model.dispose();
});

test("Restore to puts a deleted note in the folder chosen, not where it was", () => {
  store.createFolder("Work");
  const id = store.create({ title: "Old packing list", body: "sunscreen" }).id;
  const file = store.trash(id);
  const model = new NotesModel(store, 60_000);
  model.setSource({ kind: "trash" });
  model.restoreTo(file, "Work");
  expect(existsSync(join(root, "Work", "Old packing list.md"))).toBe(true);
  expect(model.getSnapshot().deleted).toEqual([]);
  model.dispose();
});

test("New Note Here makes the note in that folder, and opens the folder", () => {
  store.createFolder("Recipes");
  store.create({ title: "Groceries" });
  const model = new NotesModel(store, 60_000);
  model.setSource({ kind: "folder", name: "" });
  model.newNote("Recipes");
  const state = model.getSnapshot();
  expect(state.source).toEqual({ kind: "folder", name: "Recipes" });
  expect(state.notes.find((note) => note.id === state.selected)?.folder).toBe("Recipes");
  model.dispose();
});

test("Sort By is kept for each place, pinned notes first in each, and a renamed folder keeps its own", () => {
  store.createFolder("Work");
  for (const title of ["beta", "Alpha", "gamma"]) store.create({ folder: "Work", title });
  store.setPinned("Work/gamma.md", true);
  const model = new NotesModel(store, 60_000);
  model.setSource({ kind: "folder", name: "Work" });
  model.setOrder("title");
  expect(titles(model)).toEqual(["gamma", "Alpha", "beta"]);
  expect(noteOrders(root)).toEqual({ folders: { Work: "title" } });
  // All Notes keeps its own (Date Edited).
  model.setOrder("created", { kind: "all" });
  expect(noteOrders(root)).toEqual({ all: "created", folders: { Work: "title" } });
  model.renameFolder("Work", "Office");
  expect(noteOrders(root).folders).toEqual({ Office: "title" });
  // Read again from the sidecar by a new window.
  const again = new NotesModel(store, 60_000);
  again.setSource({ kind: "folder", name: "Office" });
  expect(titles(again)).toEqual(["gamma", "Alpha", "beta"]);
  model.dispose();
  again.dispose();
});

test("the orders: edited, created and title, pinned first in each", () => {
  const note = (title: string, modified: number, created: number, pinned = false) => ({ title, modified, created, pinned });
  const notes = [note("b", 3, 1), note("a", 1, 3), note("c", 2, 2), note("pinned", 0, 0, true)];
  expect(orderNotes(notes, "edited").map((each) => each.title)).toEqual(["pinned", "b", "c", "a"]);
  expect(orderNotes(notes, "created").map((each) => each.title)).toEqual(["pinned", "a", "c", "b"]);
  expect(orderNotes(notes, "title").map((each) => each.title)).toEqual(["pinned", "a", "b", "c"]);
});

test("Move goes on Undo: it moves the note back, and Redo moves it again", async () => {
  store.createFolder("Work");
  store.create({ title: "Design review" });
  const model = new NotesModel(store, 60_000);
  model.select("Design review.md");
  model.moveTo("Work");
  expect(model.getSnapshot().selected).toBe("Work/Design review.md");
  expect(model.undo.state.undoName).toBe("Move Note");
  await model.undoStep("undo");
  expect(existsSync(join(root, "Design review.md"))).toBe(true);
  expect(model.getSnapshot().selected).toBe("Design review.md");
  await model.undoStep("redo");
  expect(existsSync(join(root, "Work", "Design review.md"))).toBe(true);
  model.dispose();
});

test("Rename Folder goes on Undo", async () => {
  store.createFolder("Trips");
  const model = new NotesModel(store, 60_000);
  model.renameFolder("Trips", "Travel");
  expect(model.getSnapshot().folders).toEqual(["Travel"]);
  expect(model.undo.state.undoName).toBe("Rename Folder");
  await model.undoStep("undo");
  expect(model.getSnapshot().folders).toEqual(["Trips"]);
  await model.undoStep("redo");
  expect(model.getSnapshot().folders).toEqual(["Travel"]);
  model.dispose();
});

test("Delete All Recently Deleted… deletes the notes it counted; one deleted after it asked stays", () => {
  const counted = [store.trash(store.create({ title: "Old packing list" }).id), store.trash(store.create({ title: "Draft reply" }).id)];
  const model = new NotesModel(store, 60_000);
  model.setSource({ kind: "trash" });
  const late = store.trash(store.create({ title: "Deleted since" }).id);
  model.emptyTrash(counted);
  expect(model.getSnapshot().deleted.map((note) => note.id)).toEqual([late]);
  expect(model.getSnapshot().selected).toBe(late);
  model.dispose();
});
