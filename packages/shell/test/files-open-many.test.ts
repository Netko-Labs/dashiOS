/** Open on more items than Files opens at once says so, and opens none rather than an arbitrary few (review 06, files.md). */

import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Env } from "../src/shared/file-browser/env.ts";
import { folderAt } from "../src/shared/file-browser/location.ts";
import { FilesStore } from "../src/shared/file-browser/store.ts";
import type { Exec } from "../src/shared/files/exec.ts";
import { until } from "./support/time.ts";

let root = "";
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "files-open-many-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

async function folderOf(count: number): Promise<{ store: FilesStore; opened: string[] }> {
  const folder = join(root, "home", "Photos");
  mkdirSync(folder, { recursive: true });
  for (let at = 0; at < count; at++) writeFileSync(join(folder, `p${at}.txt`), "x");
  const opened: string[] = [];
  const run: Exec = async (command) => {
    if (command[0] === "gio" && command[1] === "open") opened.push(command.at(-1) as string);
    return { ok: true, code: 0, stdout: "", stderr: "" };
  };
  const env = {
    home: join(root, "home"),
    user: "alexk",
    run,
    mime: { extensions: new Map([["txt", "text/plain"]]), literals: new Map() },
    trash: { files: join(root, "trash", "files"), info: join(root, "trash", "info") },
    cache: join(root, "cache"),
    dirs: [],
    now: Date.now,
    recents: async () => [],
  } as unknown as Env;
  const store = new FilesStore(env, folderAt(folder), { watch: false });
  store.start();
  await until(() => !store.getSnapshot().loading && store.visible().length === count, "the folder to list");
  store.selectAll();
  return { store, opened };
}

test("Open on eight items opens all eight", async () => {
  const { store, opened } = await folderOf(8);
  store.openSelection();
  await until(() => opened.length === 8, "eight opens");
  expect(store.getSnapshot().notice).toBeNull();
  store.stop();
});

test("Open on more than eight items opens none and says why", async () => {
  const { store, opened } = await folderOf(12);
  store.openSelection();
  await until(() => store.getSnapshot().notice !== null || opened.length > 0, "an answer");
  expect(opened).toEqual([]);
  expect(store.getSnapshot().notice?.text).toBe("That’s 12 items. Files opens up to 8 at once: select fewer.");
  store.stop();
});
