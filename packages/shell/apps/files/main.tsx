/**
 * Files (dev.dashi.files): `bun apps/files/main.tsx [--host <path>] [--info] [folder or file or file:// URI…]`.
 * With a folder it opens there; with a file it opens the file's folder with
 * the file selected; with none, the home folder. This is what `gio open` runs
 * for `inode/directory` once Files is the default handler (src/shared/apps/first-party.ts).
 * A path is not the Metal host here: `--host` or DASHI_METAL_HOST says which.
 */

import { statSync } from "node:fs";
import { LIBRARY_APP_ID, METAL_HOST, PHOTOS_APP_ID, showCommand, spawnDetached } from "../../src/shared/apps/index.ts";
import { systemEnv } from "../../src/shared/file-browser/env.ts";
import { locationTitle } from "../../src/shared/file-browser/location.ts";
import { Operations } from "../../src/shared/file-browser/operations.ts";
import { readPrefs, writePrefs } from "../../src/shared/file-browser/prefs.ts";
import { FilesStore } from "../../src/shared/file-browser/store.ts";
import type { FileItem } from "../../src/shared/files/index.ts";
import { isTelevision } from "../../src/shared/machine/television.ts";
import { type RunningApp, runApp } from "../kit/index.ts";
import { parseArgs } from "./lib/args.ts";
import { startFrom } from "./lib/start-from.ts";
import { FILES_LEAST, FILES_SIZE, FilesWindow } from "./lib/views/view.tsx";

const kind = (path: string): boolean | null => {
  try {
    return statSync(path).isDirectory();
  } catch {
    return null;
  }
};

if (import.meta.main) {
  const env = systemEnv();
  const args = parseArgs(Bun.argv.slice(2));
  const start = startFrom(args.paths, env.home, kind);
  // The view, the sort, and Show Hidden as they were left (prefs.ts).
  const store = new FilesStore(env, start.location, { prefs: { read: () => readPrefs(), write: (prefs) => writePrefs(prefs) } });
  const ops = new Operations(store);
  store.start();
  if (start.select.length > 0) store.select(start.select);
  // The launcher's "Search files for …": open on a search for those words.
  const searchFor = process.env.DASHI_FILES_SEARCH?.trim();
  if (searchFor) store.setQuery(searchFor);
  // On a TV the remote works a view of its own (lib/tv; decisions.md D1717), loaded only there.
  const Tv = isTelevision() ? (await import("./lib/tv/view.tsx")).FilesTv : null;
  let running: RunningApp | null = null;
  // A picture opens in Photos there, among its folder's pictures (D1720), and a film in Library, which plays it
  // (D1722): each started by its command, as any app is.
  const showOnTv = (item: FileItem): boolean => {
    const app = item.mime.startsWith("image/") ? PHOTOS_APP_ID : item.mime.startsWith("video/") ? LIBRARY_APP_ID : null;
    const shown = app ? showCommand(app, item.path) : null;
    if (shown) spawnDetached(shown.exec, shown.cwd);
    return shown !== null;
  };
  const app = runApp(
    { id: "dev.dashi.files", title: "Files", size: FILES_SIZE, minSize: FILES_LEAST, host: args.host ?? process.env.DASHI_METAL_HOST ?? METAL_HOST },
    Tv ? (
      <Tv store={store} inFolder={args.paths.length > 0} onLeave={() => running?.minimize()} onShow={showOnTv} />
    ) : (
      <FilesWindow store={store} ops={ops} {...(args.info && start.select[0] ? { info: start.select[0] } : {})} />
    ),
  );
  running = app;
  // The window is named by its place (decisions.md D1101): the taskbar's pictures, the Dock's menu and the switcher
  // tell two Files windows apart ("Files · Documents"), where both said "Files".
  let named = "";
  const retitle = (): void => {
    const state = store.getSnapshot();
    const title = state.found !== null ? "Search results" : locationTitle(state.location, env.home);
    if (title === named) return;
    named = title;
    app.host.setTitle(title);
  };
  store.subscribe(retitle);
  retitle();
}
