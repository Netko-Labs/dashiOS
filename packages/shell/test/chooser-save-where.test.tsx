/**
 * Save says where it saves: during a search (or in Recents), the line under
 * the name said Home while Save put the file in the last folder shown
 * (review 06, files.md). It now names the folder the file goes to.
 */

import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type NativeTransport, render } from "@mirinjs/metal";
import { ChooserModel } from "../src/shared/file-browser/chooser-model.ts";
import { ChooserView } from "../src/shared/file-browser/chooser-view.tsx";
import type { Env } from "../src/shared/file-browser/env.ts";
import type { FilesPrefs } from "../src/shared/file-browser/prefs.ts";
import { request } from "./support/portal-file-chooser.ts";
import { settle, until } from "./support/time.ts";

let root = "";
let docs = "";
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "chooser-where-"));
  docs = join(root, "h", "Docs");
  mkdirSync(docs, { recursive: true });
  writeFileSync(join(docs, "Lease.pdf"), "%PDF");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function env(): Env {
  return {
    home: join(root, "h"),
    user: "alexk",
    mime: { extensions: new Map([["pdf", "application/pdf"]]), literals: new Map() },
    run: async () => ({ ok: false, code: 1, stdout: "", stderr: "" }),
    trash: { files: join(root, "trash/files"), info: join(root, "trash/info") },
    cache: join(root, "cache"),
    dirs: [{ name: "DOCUMENTS", path: docs }],
    now: Date.now,
    recents: async () => [],
  } as unknown as Env;
}

const PREFS: FilesPrefs = { view: "list", sort: { key: "name", ascending: true }, showHidden: false };

test("while a search shows, Save names the folder it saves in, and saves there", async () => {
  const model = new ChooserModel(request({ mode: "save" }), env(), { folder: docs, name: "Report.pdf" }, { prefs: PREFS, watch: false });
  model.start();
  await until(() => !model.store.getSnapshot().loading, "the folder to list");
  model.store.setQuery("Lease");
  await until(() => model.store.getSnapshot().found !== null && !model.store.getSnapshot().searching, "the search's results");
  const sent: string[] = [];
  const transport: NativeTransport = { send: (tree) => void sent.push(tree), onEvent() {}, onClose() {}, simulate() {}, close() {} };
  const mounted = render(<ChooserView model={model} title="Save" exists={() => false} answer={() => {}} />, transport);
  await settle();
  const shown = sent.at(-1) ?? "";
  expect({ docs: shown.includes('"in Docs"'), home: shown.includes('"in Home"') }).toEqual({ docs: true, home: false });
  expect(model.decide(() => false)).toEqual({ kind: "done", paths: [join(docs, "Report.pdf")] });
  mounted.unmount();
  model.stop();
});
