import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { MenuEntry } from "@dashi/ui";
import { type NativeEvent, type NativeTransport, render } from "@mirinjs/metal";
import { type CommandHooks, searchWeb, setWallpaper } from "../apps/preview/lib/commands.ts";
import { type ContentMenuActions, contentMenuItems, searchUrl } from "../apps/preview/lib/content-menu.ts";
import type { Snapshot } from "../apps/preview/lib/snapshot.ts";
import { Viewer } from "../apps/preview/lib/viewer.ts";
import { surfaceTarget } from "../apps/preview/lib/views/surface.tsx";
import { PreviewWindow } from "../apps/preview/lib/views/view.tsx";
import { settle, until } from "./support/time.ts";

// Preview's right-click menus (the approved menus, 18 Dec): a picture's, a PDF page's, selected text's.

/** A 1 × 1 PNG. */
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

let dir = "";
const saved: Record<string, string | undefined> = {};
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "dashi-preview-menus-"));
  for (const name of ["XDG_RUNTIME_DIR", "XDG_CONFIG_HOME"]) saved[name] = process.env[name];
  process.env.XDG_RUNTIME_DIR = dir;
  process.env.XDG_CONFIG_HOME = join(dir, "config");
});
afterAll(() => {
  for (const [name, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  rmSync(dir, { recursive: true, force: true });
});

const rows = (items: MenuEntry[]): string[] => items.map((item) => (item.type === "separator" ? "-" : `${item.label}${item.keys ? ` ${item.keys}` : ""}`));
const noActions = (ran: string[]): ContentMenuActions => ({
  copy: () => ran.push("copy"),
  openWith: (handler) => ran.push(`open with ${handler.name}`),
  openWithOther: () => ran.push("other"),
  showInFiles: () => ran.push("show"),
  exportFile: () => ran.push("export"),
  setWallpaper: () => ran.push("wallpaper"),
  info: () => ran.push("info"),
  copyPage: (page) => ran.push(`copy page ${page}`),
  rotate: (direction) => ran.push(`rotate ${direction}`),
  goToPage: () => ran.push("go to page"),
  selectAll: () => ran.push("select all"),
  searchWeb: () => ran.push("search"),
});
const HELIUM = { id: "helium.desktop", name: "Helium", file: "/usr/share/applications/helium.desktop", icon: "/i/helium.png", isDefault: false };
const LOUPE = {
  id: "org.gnome.Loupe.desktop",
  name: "Image Viewer",
  file: "/usr/share/applications/org.gnome.Loupe.desktop",
  icon: "/i/loupe.png",
  isDefault: true,
};
const all = { canCopy: true, canExport: true, canTurn: true, canBeWallpaper: true, apps: [HELIUM, LOUPE] };

test("the three menus' rows, as approved, each running its command", () => {
  const ran: string[] = [];
  const actions = noActions(ran);
  const picture = contentMenuItems({ kind: "picture" }, actions, all);
  expect(rows(picture)).toEqual(["Copy Image ❖C", "-", "Open With", "Show in Files", "Export… ⇧❖E", "-", "Set as Wallpaper", "Details ❖I"]);
  const page = contentMenuItems({ kind: "page", page: 3 }, actions, all);
  expect(rows(page)).toEqual(["Copy Page", "-", "Rotate Left ❖L", "Rotate Right ❖R", "-", "Go to Page…"]);
  const text = contentMenuItems({ kind: "text" }, actions, all);
  expect(rows(text)).toEqual(["Copy ❖C", "Select All ❖A", "-", "Search the Web"]);
  for (const item of [...picture, ...page, ...text]) if (item.type !== "separator") item.onPress?.();
  const openWith = picture[2];
  const children = openWith && openWith.type !== "separator" ? (openWith.items ?? []) : [];
  expect(rows([...children])).toEqual(["Image Viewer (default)", "Helium", "-", "Other…"]);
  for (const child of children) if (child.type !== "separator") child.onPress();
  expect(ran.splice(-3)).toEqual(["open with Image Viewer", "open with Helium", "other"]);
  expect(ran).toEqual(["copy", "show", "export", "wallpaper", "info", "copy page 3", "rotate -1", "rotate 1", "go to page", "copy", "select all", "search"]);
  const none = contentMenuItems({ kind: "picture" }, actions, { canCopy: false, canExport: false, canTurn: false, canBeWallpaper: false, apps: null });
  expect(none.filter((item) => item.type !== "separator" && item.disabled).map((item) => (item.type === "separator" ? "" : item.label))).toEqual([
    "Copy Image",
    "Export…",
    "Set as Wallpaper",
  ]);
});

test("a right click on the pages opens the text's menu while words are selected, else the page's under the pointer", () => {
  const at = { page: 2, x: 0, y: 0 };
  expect(surfaceTarget({ range: null, pointAt: () => at, page: 1 }, 10, 10)).toEqual({ kind: "page", page: 2 });
  expect(surfaceTarget({ range: null, pointAt: () => null, page: 5 }, 10, 10)).toEqual({ kind: "page", page: 5 });
  expect(surfaceTarget({ range: { start: { page: 1, word: 0 }, end: { page: 1, word: 3 } } as never, pointAt: () => at, page: 1 }, 10, 10)).toEqual({
    kind: "text",
  });
});

test("Search the Web opens the words on the launcher's search", async () => {
  const opened: string[] = [];
  await searchWeb(
    {} as CommandHooks,
    async () => "  tide pools\n of the north ",
    (url) => opened.push(url),
  );
  expect(opened).toEqual([searchUrl("tide pools of the north")]);
  expect(opened[0]).toBe("https://duckduckgo.com/?q=tide%20pools%20of%20the%20north");
  await searchWeb(
    {} as CommandHooks,
    async () => " ",
    (url) => opened.push(url),
  );
  expect(opened).toHaveLength(1);
});

test("Set as Wallpaper makes the picture the wallpaper, first among the photos, keeping the rest of the settings", () => {
  const file = join(dir, "settings-a.json");
  writeFileSync(file, JSON.stringify({ appearance: { dark: true, wallpaper: { path: "orchard", photos: ["/home/alexk/a.jpg"] } } }));
  const said: string[] = [];
  const hooks = { say: (text: string) => said.push(text) } as unknown as CommandHooks;
  setWallpaper(hooks, { path: "/home/alexk/Pictures/sea.png", name: "sea.png" } as Snapshot, file);
  const written = JSON.parse(readFileSync(file, "utf8"));
  expect(written.appearance.dark).toBe(true);
  expect(written.appearance.wallpaper).toEqual({
    path: "/home/alexk/Pictures/sea.png",
    photos: ["/home/alexk/Pictures/sea.png", "/home/alexk/a.jpg"],
    kind: "picture",
  });
  expect(said).toEqual(["“sea.png” is the wallpaper now."]);
});

test("a picture's menu opens on a right click and its Set as Wallpaper and Details act", async () => {
  const folder = join(dir, "pics");
  mkdirSync(folder);
  const path = join(folder, "sea.png");
  writeFileSync(path, PIXEL);
  const listeners: ((event: NativeEvent) => void)[] = [];
  const transport: NativeTransport = { send() {}, onEvent: (listener) => listeners.push(listener), onClose() {}, simulate() {}, close() {} };
  const viewer = new Viewer({ cacheDir: join(dir, "cache"), deviceScale: 1, memoryFile: null });
  const root = render(<PreviewWindow viewer={viewer} clipboard={{ canWrite: false, writeText: async () => false, readText: async () => null }} />, transport);
  const emit = (event: NativeEvent): void => {
    for (const listener of listeners) listener(event);
  };
  const node = (testID: string): string => {
    const id = root.nodeId(testID);
    if (!id) throw new Error(`no node ${testID}`);
    return id;
  };
  emit({ type: "chrome", nodeId: "root", titleBar: "unified", controls: { x: 8, y: 8, width: 60, height: 28 } });
  await viewer.open(path);
  await until(() => root.nodeId("canvas") !== undefined);
  emit({ type: "contextmenu", nodeId: node("canvas"), x: 300, y: 200 } as NativeEvent);
  await until(() => root.nodeId("content-menu") !== undefined);
  emit({ type: "press", nodeId: node("content-menu:Set as Wallpaper") });
  await until(() => root.nodeId("content-menu") === undefined);
  const written = JSON.parse(readFileSync(join(dir, "config", "dashi", "settings.json"), "utf8"));
  expect(written.appearance.wallpaper.path).toBe(path);
  emit({ type: "contextmenu", nodeId: node("canvas"), x: 300, y: 200 } as NativeEvent);
  await until(() => root.nodeId("content-menu") !== undefined);
  emit({ type: "press", nodeId: node("content-menu:Details") });
  await until(() => root.nodeId("info") !== undefined || root.nodeId("info-sheet") !== undefined);
  await settle();
  root.unmount();
});
