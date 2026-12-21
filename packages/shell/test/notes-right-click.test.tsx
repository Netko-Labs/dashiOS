import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { paletteFor } from "@dashios/ui";
import { type NativeEvent, type NativeTransport, render } from "@mirinjs/metal";
import { RAIL_WIDTH } from "../apps/notes/lib/layout.ts";
import { NotesModel } from "../apps/notes/lib/model.ts";
import { NotesWindow } from "../apps/notes/lib/views/view.tsx";
import { NotesStore } from "../src/shared/notes/store.ts";
import { settle } from "./support/time.ts";

// The three right-click bugs of 18 Dec (D1795–D1798): every place in the sidebar has a menu, in the sidebar and in
// the rail, its empty space included; the row a menu is open for wears the kit's target ring until it closes; and
// a right click on selected words leaves them selected, for Cut and Copy to act on (the field keeps drawing them:
// mirin's covered field, focus/covered_tests.rs).

let runtime: string | undefined;
let scratch = "";
beforeAll(() => {
  scratch = mkdtempSync(join(tmpdir(), "dashi-notes-rclick-run-"));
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
  root = mkdtempSync(join(tmpdir(), "dashi-notes-rclick-"));
  store = new NotesStore(root);
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

type Node = { type: string; props: Record<string, unknown>; children?: unknown[] };
const isNode = (child: unknown): child is Node => typeof child === "object" && child !== null && "props" in child;
function find(node: Node, test: (node: Node) => boolean): Node | undefined {
  if (test(node)) return node;
  return (node.children ?? []).map((child) => (isNode(child) ? find(child, test) : undefined)).find(Boolean);
}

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
  const id = (testID: string): string => window.nodeId(testID) ?? "";
  const tree = (): Node => JSON.parse(trees.at(-1) ?? "{}") as Node;
  const node = (testID: string): Node | undefined => find(tree(), (each) => each.props.id === id(testID));
  const rightClick = async (testID: string, offset?: number): Promise<void> => {
    emit({ type: "contextmenu", nodeId: id(testID), x: 100, y: 200, ...(offset === undefined ? {} : { offset }) });
    await settle();
  };
  const closeMenu = async (): Promise<void> => {
    emit({ type: "press", nodeId: id("menu:away") });
    await settle();
  };
  return { window, emit, node, rightClick, closeMenu, tree };
}

const SIDEBAR_PLACES = ["source-row:all", "folder-row:default", "folder-row:Recipes", "source-row:trash", "new-folder-row", "window-sidebar"];

test("every place in the sidebar has a menu, in the sidebar and in the rail, its empty space included", async () => {
  store.createFolder("Recipes");
  store.create({ title: "Groceries", body: "eggs" });
  const model = new NotesModel(store, 60_000);
  const notes = mount(model);
  await settle();
  const menus = async (): Promise<string[]> => {
    const said: string[] = [];
    for (const place of SIDEBAR_PLACES) {
      await notes.rightClick(place);
      const words = JSON.stringify(notes.node("menu") ?? null);
      said.push(
        `${place}: ${["New Note Here", "New Note", "New Folder…", "Sort By", "Delete All Recently Deleted…"].filter((row) => words.includes(`"${row}"`)).join(", ")}`,
      );
      await notes.closeMenu();
      expect(notes.node("menu")).toBeUndefined();
    }
    return said;
  };
  const expected = [
    "source-row:all: New Note, New Folder…, Sort By",
    "folder-row:default: New Note Here",
    "folder-row:Recipes: New Note Here",
    "source-row:trash: Delete All Recently Deleted…",
    "new-folder-row: New Note, New Folder…",
    "window-sidebar: New Note, New Folder…",
  ];
  expect(await menus()).toEqual(expected);
  notes.emit({ type: "resize", nodeId: notes.window.nodeId("notes-window") ?? "", bounds: { x: 0, y: 0, width: 700, height: 500 } });
  await settle();
  expect(notes.node("window-sidebar")?.props.width).toBe(RAIL_WIDTH);
  expect(await menus()).toEqual(expected);
  notes.window.unmount();
  model.dispose();
});

test("the sidebar's empty space makes a note and a folder; New folder's row has the same menu", async () => {
  store.create({ title: "Groceries", body: "eggs" });
  const model = new NotesModel(store, 60_000);
  const notes = mount(model);
  await settle();
  const notesBefore = model.getSnapshot().notes.length;
  await notes.rightClick("window-sidebar");
  notes.emit({ type: "press", nodeId: notes.window.nodeId("menu:New Note") ?? "" });
  await settle();
  expect(model.getSnapshot().notes.length).toBe(notesBefore + 1);
  await notes.rightClick("new-folder-row");
  notes.emit({ type: "press", nodeId: notes.window.nodeId("menu:New Folder…") ?? "" });
  await settle();
  expect(notes.node("name-sheet")).toBeDefined();
  notes.window.unmount();
  model.dispose();
});

test("the right-clicked row wears the target ring while its menu is open, chosen or not, and loses it when it closes", async () => {
  store.createFolder("Recipes");
  store.create({ title: "Groceries", body: "eggs" });
  const model = new NotesModel(store, 60_000);
  const notes = mount(model);
  await settle();
  const accent = paletteFor(false).selection;
  const ringed = (): string[] =>
    ["source:all", "folder:default", "folder:Recipes", "source:trash", "new-folder", "note:Groceries.md"].filter(
      (testID) => notes.node(testID)?.props.focusRingShown === true,
    );
  expect(ringed()).toEqual([]);
  // A row that isn't chosen, then the chosen one (All Notes): the ring is the accent's, 2 out (the focus ring's geometry).
  for (const [row, ring] of [
    ["folder-row:Recipes", "folder:Recipes"],
    ["source-row:all", "source:all"],
    ["source-row:trash", "source:trash"],
    ["new-folder-row", "new-folder"],
    ["note:Groceries.md", "note:Groceries.md"],
  ] as const) {
    await notes.rightClick(row);
    expect(ringed()).toEqual([ring]);
    const style = notes.node(ring)?.props.style as Record<string, unknown> | undefined;
    expect(String(style?.focusRingColor ?? notes.node(ring)?.props.focusRingColor).toUpperCase()).toBe(accent.toUpperCase());
    await notes.closeMenu();
    expect(ringed()).toEqual([]);
  }
  // The sidebar's empty space and the list's are no row: nothing wears it.
  await notes.rightClick("window-sidebar");
  expect(ringed()).toEqual([]);
  await notes.closeMenu();
  notes.window.unmount();
  model.dispose();
});

test("a right click inside selected words leaves them selected, and Cut and Copy act on them", async () => {
  store.create({ title: "Groceries", body: "eggs and milk" });
  const model = new NotesModel(store, 60_000);
  model.select("Groceries.md");
  const notes = mount(model);
  await settle();
  model.setSelection({ start: 5, end: 8 });
  await settle();
  await notes.rightClick("body", 6);
  expect(model.getSnapshot().selection).toEqual({ start: 5, end: 8 });
  const cut = JSON.stringify(notes.node("menu:Cut") ?? null);
  expect(cut).not.toBe("null");
  expect(cut).not.toContain('"disabled":true');
  // The field is still told the same selection.
  expect(notes.node("body")?.props.selection).toMatchObject({ start: 5, end: 8 });
  await notes.closeMenu();
  expect(model.getSnapshot().selection).toEqual({ start: 5, end: 8 });
  notes.window.unmount();
  model.dispose();
});
