/**
 * Notes (dev.dashi.notes): `bun apps/notes/main.tsx [host]`. The notes are
 * Markdown files under ~/Documents/Notes (store.ts); this is the window on
 * them. `DASHI_NOTES_DIR` points it somewhere else.
 */

import { dirname } from "node:path";
import { pathToFileURL } from "node:url";
import { defaultRoot, NotesStore } from "../../src/shared/notes/index.ts";
import { onWindowTyping, runApp } from "../kit/index.ts";
import { NOTES_MIN_SIZE } from "./lib/layout.ts";
import { NotesModel } from "./lib/model.ts";
import type { NotesHost } from "./lib/views/content.tsx";
import { NOTES_SIZE, NotesWindow } from "./lib/views/view.tsx";
import { watchNotes } from "./lib/watch.ts";

const store = new NotesStore(defaultRoot());
store.purgeExpired();
const model = new NotesModel(store);

/** A link from a note opens in its app when it is a web or mail address; nothing else is opened. */
function openLink(url: string): void {
  if (!/^(?:https?:\/\/|mailto:)\S+$/i.test(url)) return;
  const opener = Bun.which("gio") ? ["gio", "open", url] : ["xdg-open", url];
  try {
    Bun.spawn(opener, { stdout: "ignore", stderr: "ignore" });
  } catch {
    // Nothing to open it with: the link stays text.
  }
}

/**
 * Show in Files: Dashi's Files answers the file manager service (src/file-manager.ts), a folder's window with
 * the note chosen in it, or the folder itself; without gdbus, the folder opens as any folder would.
 */
function showInFiles(path: string, folder: boolean): void {
  const uri = pathToFileURL(path).href.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const gdbus = Bun.which("gdbus");
  const method = `org.freedesktop.FileManager1.${folder ? "ShowFolders" : "ShowItems"}`;
  const command = gdbus
    ? [
        gdbus,
        "call",
        "--session",
        "--dest",
        "org.freedesktop.FileManager1",
        "--object-path",
        "/org/freedesktop/FileManager1",
        "--method",
        method,
        `['${uri}']`,
        "",
      ]
    : ["gio", "open", folder ? path : dirname(path)];
  try {
    Bun.spawn(command, { stdout: "ignore", stderr: "ignore" });
  } catch {
    // Nothing to show it with.
  }
}

// The view reaches the window through the app once it exists.
const host: NotesHost = { scroll: () => {}, press: () => {}, openLink, showInFiles };

const app = runApp(
  // Edit's rows act on the field with the keyboard themselves (Cut, Copy, Paste, Select All as its keys), and its Undo is the note's.
  { id: "dev.dashi.notes", title: "Notes", size: NOTES_SIZE, minSize: NOTES_MIN_SIZE, textChordsToFields: false },
  <NotesWindow model={model} host={host} />,
);
host.scroll = (testID, dy) => {
  const id = app.root.nodeId(testID);
  if (id) app.host.simulate({ kind: "scroll", id, dy });
};
host.press = (keystroke) => app.host.simulate({ kind: "key", keystroke });
// Whether a field has the keyboard: ❖⌫ is then the field's (to the line's start), not Delete Note's.
let typing = false;
onWindowTyping(app.host, (now) => {
  typing = now;
});
host.typing = () => typing;

const stopWatching = watchNotes(store.root, () => model.reload());
/** A timer: expired notes leave Recently Deleted once an hour. */
const PURGE_EVERY_MS = 3_600_000;
const purge = setInterval(() => {
  if (store.purgeExpired() > 0) model.reload();
}, PURGE_EVERY_MS);
purge.unref();

// Whatever is typed and not yet saved is written before the process goes (the window closing ends it at once).
const finish = (): void => {
  stopWatching();
  model.dispose();
};
process.on("exit", finish);
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(signal, () => process.exit(0));
