import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTextSizeSource } from "@dashios/ui";
import { type NativeEvent, type NativeTransport, render } from "@mirinjs/metal";
import { NotesModel } from "../apps/notes/lib/model.ts";
import { NotesWindow } from "../apps/notes/lib/views/view.tsx";
import { NotesStore } from "../src/shared/notes/store.ts";
import { settle } from "./support/time.ts";

// Right clicks in the notes window open the menu of the place clicked (v10 menus, 11): a note, a folder, All
// Notes, the list's empty space, Recently Deleted, and the text, whose link puts its rows first.

let runtime: string | undefined;
let scratch = "";
beforeAll(() => {
  scratch = mkdtempSync(join(tmpdir(), "dashi-notes-menus-run-"));
  runtime = process.env.XDG_RUNTIME_DIR;
  process.env.XDG_RUNTIME_DIR = scratch;
});
afterAll(() => {
  if (runtime === undefined) delete process.env.XDG_RUNTIME_DIR;
  else process.env.XDG_RUNTIME_DIR = runtime;
  rmSync(scratch, { recursive: true, force: true });
});

let root = "";
let store: NotesStore;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "dashi-notes-menus-"));
  store = new NotesStore(root);
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function mount(model: NotesModel) {
  const trees: string[] = [];
  const listeners: ((event: NativeEvent) => void)[] = [];
  const transport: NativeTransport = {
    send: (tree) => trees.push(tree),
    onEvent: (listener) => listeners.push(listener),
    onClose() {},
    simulate() {},
    close() {},
  };
  const window = render(<NotesWindow model={model} host={{ scroll: () => {}, press: () => {}, openLink: () => {} }} />, transport);
  const emit = (event: NativeEvent): void => {
    for (const listener of listeners) listener(event);
  };
  emit({ type: "chrome", nodeId: "root", titleBar: "unified", controls: { x: 8, y: 8, width: 60, height: 28 } });
  const rightClick = async (testID: string, offset?: number): Promise<string> => {
    emit({ type: "contextmenu", nodeId: window.nodeId(testID) ?? "", x: 300, y: 200, ...(offset === undefined ? {} : { offset }) });
    await settle();
    return trees.at(-1) ?? "";
  };
  return { window, rightClick };
}

/** The menu's words in the order the tree has them. */
const words = (tree: string, labels: readonly string[]): string[] =>
  labels.filter((label) => tree.includes(`"${label}"`)).sort((a, b) => tree.indexOf(`"${a}"`) - tree.indexOf(`"${b}"`));

test("a note's, a folder's, All Notes', the list's and Recently Deleted's menus open where they are clicked", async () => {
  store.createFolder("Recipes");
  store.create({ title: "Groceries", body: "eggs" });
  store.trash(store.create({ title: "Old packing list" }).id);
  const model = new NotesModel(store, 60_000);
  const { window, rightClick } = mount(model);
  await settle();
  expect(words(await rightClick("note:Groceries.md"), ["Pin Note", "Duplicate", "Move to", "Copy as Markdown", "Show in Files", "Delete"])).toEqual([
    "Pin Note",
    "Duplicate",
    "Move to",
    "Copy as Markdown",
    "Show in Files",
    "Delete",
  ]);
  expect(words(await rightClick("folder-row:Recipes"), ["New Note Here", "Rename Folder…", "Copy Path", "Delete Folder…"])).toHaveLength(4);
  expect(words(await rightClick("source-row:all"), ["New Note", "New Folder…", "Sort By"])).toEqual(["New Note", "New Folder…", "Sort By"]);
  expect(await rightClick("note-list")).toContain('"Sort By"');
  expect(await rightClick("source-row:trash")).toContain('"Delete All Recently Deleted…"');
  window.unmount();
  model.dispose();
});

test("the text's menu: a link under the pointer puts Open Link, Copy Link and Edit Link first", async () => {
  const body = "Tram times on [the map](https://carris.pt).";
  store.create({ title: "Lisbon trip", body });
  const model = new NotesModel(store, 60_000);
  model.select("Lisbon trip.md");
  const { window, rightClick } = mount(model);
  await settle();
  // The field says where in its shown text: the link's words, "the map", are shown without their brackets.
  const tree = await rightClick("body", "Tram times on t".length);
  expect(words(tree, ["Open Link", "Copy Link", "Edit Link", "Undo", "Cut", "Copy as Markdown", "Format", "Find"])).toEqual([
    "Open Link",
    "Copy Link",
    "Edit Link",
    "Undo",
    "Cut",
    "Copy as Markdown",
    "Format",
    "Find",
  ]);
  window.unmount();
  model.dispose();
});

test("at Largest text a menu may grow 1.5 times as wide, so Delete All Recently Deleted… isn't cut short", async () => {
  store.trash(store.create({ title: "Old packing list" }).id);
  const model = new NotesModel(store, 60_000);
  const { window, rightClick } = mount(model);
  await settle();
  expect(await rightClick("source-row:trash")).toContain('"maxWidth":280');
  setTextSizeSource({ subscribe: () => () => {}, textSize: () => 1.5 });
  try {
    expect(await rightClick("source-row:trash")).toContain('"maxWidth":420');
  } finally {
    setTextSizeSource({ subscribe: () => () => {}, textSize: () => 1 });
  }
  window.unmount();
  model.dispose();
});
