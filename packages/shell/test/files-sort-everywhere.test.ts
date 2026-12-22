/**
 * Every sort Files offers sorts, wherever it is offered: by Kind in Recents
 * and in a search's results, by Date Modified and Kind in the Trash, though
 * no column there shows them; and the tick is on the sort in force, none in
 * Recents' and the Trash's own order (review 06, files.md).
 */

import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { menuSpecs } from "../apps/files/lib/appmenus.ts";
import type { Env } from "../src/shared/file-browser/env.ts";
import { folderAt, type Location } from "../src/shared/file-browser/location.ts";
import { Operations } from "../src/shared/file-browser/operations.ts";
import { FilesStore } from "../src/shared/file-browser/store.ts";
import { until } from "./support/time.ts";

let root = "";
let docs = "";
let trash = { files: "", info: "" };
// By name: a, b, c. By kind: PDF, PNG, WebM (also in that order with generic MIME labels): c, a, b.
const NAMES = ["a.png", "b.webm", "c.pdf"];

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "files-sort-"));
  docs = join(root, "home", "Docs");
  trash = { files: join(root, "trash", "files"), info: join(root, "trash", "info") };
  for (const dir of [docs, trash.files, trash.info]) mkdirSync(dir, { recursive: true });
  NAMES.forEach((name, at) => {
    writeFileSync(join(docs, name), "x");
    writeFileSync(join(trash.files, name), "x");
    // Modified: b, then c, then a (oldest first); deleted in name order.
    const modified = new Date(Date.UTC(2026, 0, [3, 1, 2][at] as number));
    utimesSync(join(trash.files, name), modified, modified);
    writeFileSync(join(trash.info, `${name}.trashinfo`), `[Trash Info]\nPath=${join(docs, name)}\nDeletionDate=2026-11-0${at + 1}T02:00:00\n`);
  });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

async function files(location: Location): Promise<FilesStore> {
  const env = {
    home: join(root, "home"),
    user: "alexk",
    run: async () => ({ ok: false, code: 1, stdout: "", stderr: "" }),
    mime: {
      extensions: new Map([
        ["webm", "video/webm"],
        ["png", "image/png"],
        ["pdf", "application/pdf"],
      ]),
      literals: new Map(),
    },
    trash,
    cache: join(root, "cache"),
    dirs: [],
    now: Date.now,
    recents: async () => NAMES.map((name, at) => ({ path: join(docs, name), time: at + 1 })),
  } as unknown as Env;
  const store = new FilesStore(env, location, { watch: false });
  store.start();
  await until(() => !store.getSnapshot().loading && store.visible().length === NAMES.length, "the listing");
  return store;
}

const names = (store: FilesStore): string[] => store.visible().map((item) => item.name);
const ticked = (store: FilesStore): string[] =>
  menuSpecs(store.getSnapshot(), store, new Operations(store))
    .flatMap((menu) => menu.items)
    .flatMap((item) => ("id" in item && item.id.startsWith("sort-") && item.id !== "sort-reverse" && item.checked ? [item.id] : []));

test("Recents sorts by Kind, and ticks no sort while in its own order", async () => {
  const store = await files({ kind: "recents" });
  expect(ticked(store)).toEqual([]);
  store.setSort({ key: "kind", ascending: true });
  expect(names(store)).toEqual(["c.pdf", "a.png", "b.webm"]);
  expect(ticked(store)).toEqual(["sort-kind"]);
  store.stop();
});

test("a search's results sort by Kind", async () => {
  const store = await files(folderAt(docs));
  store.setQuery(".");
  await until(() => store.getSnapshot().found?.length === NAMES.length && !store.getSnapshot().searching, "the results");
  store.setSort({ key: "kind", ascending: true });
  expect(names(store)).toEqual(["c.pdf", "a.png", "b.webm"]);
  store.stop();
});

test("the Trash sorts by Date Modified and by Kind", async () => {
  const store = await files({ kind: "trash" });
  expect(ticked(store)).toEqual([]);
  store.setSort({ key: "modified", ascending: true });
  expect(names(store)).toEqual(["b.webm", "c.pdf", "a.png"]);
  store.setSort({ key: "kind", ascending: true });
  expect(names(store)).toEqual(["c.pdf", "a.png", "b.webm"]);
  store.stop();
});
