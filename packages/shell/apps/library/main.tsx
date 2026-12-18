/**
 * Library (dev.dashi.library): `bun apps/library/main.tsx [--host <path>] [a film]`. For a TV (docs/tv/design.md,
 * "Apps"; decisions.md D1722): the films in the Videos folder, and one film on the whole screen, worked with the
 * remote. The film is decoded by dashi-play, a process of its own, and shown through an `Embed` (docs/play.md). With
 * a film on its command line (Files on a TV opens one so) it plays that film, and Back or its end ends Library.
 */

import { statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname } from "node:path";
import { METAL_HOST } from "../../src/shared/apps/index.ts";
import { readFolder, systemMimeIndex, tilde, userDirs } from "../../src/shared/files/index.ts";
import { type Film, findFilms } from "../../src/shared/films/index.ts";
import { cacheRoot, pruneCache } from "../../src/shared/pictures/index.ts";
import { type RunningApp, runApp } from "../kit/index.ts";
import { parseArgs } from "./lib/args.ts";
import { TvLibrary } from "./lib/model.ts";
import { FilmOnBus } from "./lib/mpris.ts";
import { Places, systemPlaces } from "./lib/places.ts";
import { systemPlay } from "./lib/play/producer.ts";
import { Stills, systemStills } from "./lib/stills.ts";
import { LibraryTv } from "./lib/view.tsx";

/** A window's size where it is one (a checkout on a desktop): a TV's shell fills the screen with it. */
const LIBRARY_SIZE = { width: 960, height: 540 } as const;
const LIBRARY_LEAST = { width: 640, height: 360 } as const;

/** The film at `path` as Library knows a film, when it is a file. */
function filmAt(path: string): Film | null {
  try {
    const stat = statSync(path);
    if (!stat.isFile()) return null;
    const name = basename(path);
    const dot = name.lastIndexOf(".");
    return { path, name: dot > 0 ? name.slice(0, dot) : name, folder: basename(dirname(path)), mtime: stat.mtimeMs, size: stat.size };
  } catch {
    return null;
  }
}

if (import.meta.main) {
  const args = parseArgs(Bun.argv.slice(2));
  const home = process.env.HOME || homedir();
  const videos = userDirs().find((dir) => dir.name === "VIDEOS")?.path ?? `${home}/Videos`;
  const mime = systemMimeIndex();
  const cache = cacheRoot(process.env, home, "library");
  pruneCache(cache);
  const stills = new Stills(systemStills(cache));
  let running: RunningApp | null = null;
  const said = (error: unknown): void => console.error("dev.dashi.library: the screen couldn't be kept on:", error);
  const alone = args.path ? filmAt(args.path) : null;
  const library = new TvLibrary(
    {
      films: () => findFilms(videos, async (folder) => (await readFolder(folder, mime)).items),
      about: (film) => stills.peek(film)?.still ?? null,
      places: new Places(systemPlaces()),
      play: systemPlay(),
      // The portal's Inhibit, which the shell answers: the screen neither dims nor turns off while a film plays.
      awake: (on) => void running?.host.desktop?.preventIdleSleep(on).catch(said),
      leave: () => (alone ? running?.quit() : running?.minimize()),
      now: () => Date.now(),
      said: (line) => console.error(`dev.dashi.library: ${line}`),
    },
    alone,
  );
  running = runApp(
    { id: "dev.dashi.library", title: "Library", size: LIBRARY_SIZE, minSize: LIBRARY_LEAST, host: args.host ?? process.env.DASHI_METAL_HOST ?? METAL_HOST },
    <LibraryTv library={library} stills={stills} folder={tilde(videos, home)} alone={alone !== null} />,
  );
  // Put away, or behind the home (the TV button), a film waits and the screen may rest; in front again, the films
  // are the disk's.
  // The open film as a player on the bus, which the remote's Play goes to (lib/mpris.ts; decisions.md D1729).
  const bus = new FilmOnBus(library, undefined, (line) => console.error(`dev.dashi.library: ${line}`));
  const seen = (visible: boolean): void => {
    library.seen(visible);
    bus.seen(visible);
  };
  running.host.onEvent((event) => {
    if (event.type === "visibility") seen(event.visible);
    else if (event.type === "active") seen(event.active);
  });
  // Library ending by any road ends the film, and keeps its place.
  process.on("exit", () => library.close());
}
