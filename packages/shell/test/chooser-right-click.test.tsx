/**
 * A chooser has no menus: a right-click on a file there does nothing. It
 * used to pick the file it landed on, and in Save that put the file's name
 * in place of the one being typed (review 06, files.md).
 */

import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type NativeEvent, type NativeRoot, type NativeTransport, render } from "@mirinjs/metal";
import { ChooserModel } from "../src/shared/file-browser/chooser-model.ts";
import { ChooserView } from "../src/shared/file-browser/chooser-view.tsx";
import type { Env } from "../src/shared/file-browser/env.ts";
import type { FilesPrefs } from "../src/shared/file-browser/prefs.ts";
import { request } from "./support/portal-file-chooser.ts";
import { settle, until } from "./support/time.ts";

let root = "";
let docs = "";
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "chooser-right-"));
  docs = join(root, "h", "Docs");
  mkdirSync(docs, { recursive: true });
  for (const name of ["Lease.pdf", "Taxes.pdf"]) writeFileSync(join(docs, name), "%PDF");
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

for (const view of ["icons", "list"] as const) {
  test(`in Save, a right-click on a file (${view}) keeps the name typed and picks nothing`, async () => {
    const prefs: FilesPrefs = { view, sort: { key: "name", ascending: true }, showHidden: false };
    const model = new ChooserModel(request({ mode: "save" }), env(), { folder: docs, name: "Report.pdf" }, { prefs, watch: false });
    model.start();
    await until(() => !model.store.getSnapshot().loading, "the folder to list");
    const listeners: ((event: NativeEvent) => void)[] = [];
    const transport: NativeTransport = { send() {}, onEvent: (listener) => listeners.push(listener), onClose() {}, simulate() {}, close() {} };
    const mounted: NativeRoot = render(<ChooserView model={model} title="Save" exists={() => false} answer={() => {}} />, transport);
    await settle();
    const lease = join(docs, "Lease.pdf");
    const target = view === "icons" ? `item:${lease}` : `list:row:${lease}`;
    const nodeId = mounted.nodeId(target);
    expect(nodeId).toBeTruthy();
    for (const listener of listeners) listener({ type: "contextmenu", nodeId, x: 10, y: 10 } as NativeEvent);
    await settle();
    expect(model.getSnapshot().name).toBe("Report.pdf");
    expect(model.store.getSnapshot().selection).toEqual([]);
    mounted.unmount();
    model.stop();
  });
}
