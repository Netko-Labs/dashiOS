import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NotesModel } from "../apps/notes/lib/model.ts";
import { NotesStore } from "../src/shared/notes/store.ts";

let root = "";
let store: NotesStore;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "dashi-notes-purge-"));
  store = new NotesStore(root);
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test("Delete Forever deletes the note it asked about, never the one selected after it went", () => {
  const first = store.trash(store.create({ title: "Alpha", body: "a" }).id);
  const second = store.trash(store.create({ title: "Beta", body: "b" }).id);
  const model = new NotesModel(store, 60_000);
  model.setSource({ kind: "trash" });
  model.select(first);
  // The question “Delete Alpha?” is open; meanwhile Alpha leaves (expiry, another program) and the list selects Beta.
  store.purge(first);
  model.reload();
  expect(model.getSnapshot().selected).toBe(second);

  model.purge(first);
  expect(model.getSnapshot().deleted.map((note) => note.id)).toEqual([second]);
});

test("Delete Forever on a note still there deletes that note", () => {
  const first = store.trash(store.create({ title: "Alpha", body: "a" }).id);
  const second = store.trash(store.create({ title: "Beta", body: "b" }).id);
  const model = new NotesModel(store, 60_000);
  model.setSource({ kind: "trash" });
  model.select(second);
  model.purge(first);
  expect(model.getSnapshot().deleted.map((note) => note.id)).toEqual([second]);
  expect(store.scan().deleted.map((note) => note.id)).toEqual([second]);
});
