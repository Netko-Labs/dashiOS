import { afterAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { MenuEntry, MenuItem } from "@dashios/ui";
import { itemMenu, openWithRows } from "../apps/files/lib/menus.ts";
import type { WindowActions } from "../src/shared/file-browser/context.ts";
import type { Operations } from "../src/shared/file-browser/operations.ts";
import type { FilesStore } from "../src/shared/file-browser/store.ts";
import { appsFor, type FileItem, type OpenWithApp } from "../src/shared/files/index.ts";

// Files' Open With ▸ (D1759): the default app first and marked, the others, and Other… for the sheet.

const dir = mkdtempSync(join(tmpdir(), "open-with-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const label = (entry: MenuEntry): string => ("label" in entry ? entry.label : "-");

const PREVIEW: OpenWithApp = { id: "dev.dashi.preview.desktop", name: "Preview", file: "/a/preview.desktop", icon: "/i/preview.png", isDefault: true };
const HELIUM: OpenWithApp = { id: "helium.desktop", name: "Helium", file: "/a/helium.desktop", icon: "/i/helium.png" };

test("the default app leads, marked, and Other… opens today's sheet; with no apps yet, only Other…", () => {
  const ran: string[] = [];
  const rows = openWithRows(
    [HELIUM, PREVIEW],
    (app) => ran.push(app.name),
    () => ran.push("other"),
  );
  expect(rows.map(label)).toEqual(["Preview (default)", "Helium", "-", "Other…"]);
  expect(rows.map((row) => ("icon" in row ? row.icon : undefined))).toEqual(["/i/preview.png", "/i/helium.png", undefined, undefined]);
  for (const row of rows) if ("onPress" in row) row.onPress();
  expect(ran).toEqual(["Preview", "Helium", "other"]);
  expect(
    openWithRows(
      null,
      () => {},
      () => {},
    ).map(label),
  ).toEqual(["Other…"]);
});

test("a file's menu has Open With ▸ where Open With… was, and its rows open the file", () => {
  const opened: string[] = [];
  const photo = { path: "/home/alexk/Pictures/harbour.jpg", name: "harbour.jpg", kind: "file", mime: "image/jpeg" } as unknown as FileItem;
  const store = {
    getSnapshot: () => ({ location: { kind: "folder", path: "/home/alexk/Pictures" }, found: null }),
    env: { trash: { files: "/t" } },
  } as unknown as FilesStore;
  const ops = {
    writable: true,
    canCompress: false,
    writableInto: () => true,
    openWith: async (app: OpenWithApp, item: FileItem) => void opened.push(`${app.name} ${item.name}`),
  } as unknown as Operations;
  const actions = { openWith: (path: string) => opened.push(`sheet ${path}`) } as unknown as WindowActions;
  const menu = itemMenu({ store, ops, actions }, [photo], [PREVIEW, HELIUM]);
  expect(menu.map(label).slice(0, 2)).toEqual(["Open", "Open With"]);
  const row = menu[1] as MenuItem;
  for (const child of row.items ?? []) if ("onPress" in child) child.onPress();
  expect(opened).toEqual(["Preview harbour.jpg", "Helium harbour.jpg", "sheet /home/alexk/Pictures/harbour.jpg"]);
});

test("the apps for a type come with the default first and marked", async () => {
  mkdirSync(join(dir, "applications"), { recursive: true });
  writeFileSync(join(dir, "applications", "helium.desktop"), "[Desktop Entry]\nName=Helium\nExec=helium %u\nIcon=helium\n");
  writeFileSync(join(dir, "applications", "dev.dashi.preview.desktop"), "[Desktop Entry]\nName=Preview\nExec=preview %f\nIcon=preview\n");
  const gio = [
    "Default application for “image/jpeg”: dev.dashi.preview.desktop",
    "Registered applications:",
    "\thelium.desktop",
    "\tdev.dashi.preview.desktop",
    "Recommended applications:",
    "\thelium.desktop",
    "\tdev.dashi.preview.desktop",
  ].join("\n");
  const apps = await appsFor("image/jpeg", async () => ({ ok: true, code: 0, stdout: gio, stderr: "" }), [dir]);
  expect(apps.map((app) => [app.name, app.isDefault === true])).toEqual([
    ["Preview", true],
    ["Helium", false],
  ]);
});
