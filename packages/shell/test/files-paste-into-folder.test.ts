/** Paste from a folder's right-click goes into that folder, not the one shown (review 06, files.md). */

import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { MenuEntry } from "@dashios/ui";
import { itemMenu } from "../apps/files/lib/menus.ts";
import type { WindowActions } from "../src/shared/file-browser/context.ts";
import type { Env } from "../src/shared/file-browser/env.ts";
import { folderAt } from "../src/shared/file-browser/location.ts";
import { Operations } from "../src/shared/file-browser/operations.ts";
import { FilesStore } from "../src/shared/file-browser/store.ts";
import type { FileItem } from "../src/shared/files/items.ts";
import { until } from "./support/time.ts";

let root = "";
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "files-paste-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function files(): { store: FilesStore; ops: Operations; folder: string } {
  const folder = join(root, "home", "Work");
  mkdirSync(join(folder, "Inbox"), { recursive: true });
  const env = {
    home: join(root, "home"),
    user: "alexk",
    run: async () => ({ ok: false, code: 1, stdout: "", stderr: "" }),
    trash: { files: join(root, "trash", "files"), info: join(root, "trash", "info") },
    dirs: [],
    now: Date.now,
    recents: async () => [],
    clipboard: { canWrite: true, write: async () => true, read: async () => null },
  } as unknown as Env;
  const store = new FilesStore(env, folderAt(folder), { watch: false });
  return { store, ops: new Operations(store), folder };
}

const press = (entries: MenuEntry[], label: string): void => {
  const entry = entries.find((each) => typeof each === "object" && "label" in each && each.label === label);
  if (!entry || typeof entry !== "object" || !("onPress" in entry) || entry.disabled) throw new Error(`no usable ${label}`);
  entry.onPress?.();
};

test("Paste on a folder copies into it", async () => {
  const { store, ops, folder } = files();
  const source = join(root, "home", "a.txt");
  writeFileSync(source, "a");
  ops.copy([{ path: source } as FileItem]);
  const inbox = { path: join(folder, "Inbox"), name: "Inbox", kind: "folder", hidden: false } as FileItem;
  press(itemMenu({ store, ops, actions: {} as WindowActions }, [inbox]), "Paste");
  await until(() => existsSync(join(folder, "Inbox", "a.txt")) || existsSync(join(folder, "a.txt")), "the paste");
  expect(existsSync(join(folder, "Inbox", "a.txt"))).toBe(true);
  expect(existsSync(join(folder, "a.txt"))).toBe(false);
  store.stop();
});
