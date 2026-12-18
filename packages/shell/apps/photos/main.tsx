/**
 * Photos (dev.dashi.photos): `bun apps/photos/main.tsx [--host <path>] [a picture]`. For a TV (docs/tv/design.md,
 * "Apps"; decisions.md D1720): the Pictures folder's albums, an album's pictures and one picture on the whole screen,
 * worked with the remote. With a picture on its command line (Files on a TV opens one so) it shows that picture among
 * its folder's, and Back ends it. It only looks: nothing is moved, changed or deleted.
 */

import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname } from "node:path";
import { METAL_HOST } from "../../src/shared/apps/index.ts";
import { readFolder, systemMimeIndex, tilde, userDirs } from "../../src/shared/files/index.ts";
import { cacheRoot, pruneCache } from "../../src/shared/pictures/index.ts";
import { type RunningApp, runApp } from "../kit/index.ts";
import { findAlbums, picturesOf } from "./lib/albums.ts";
import { parseArgs } from "./lib/args.ts";
import { systemCopies } from "./lib/copies.ts";
import { TvPhotos } from "./lib/model.ts";
import { shownWith } from "./lib/shown.ts";
import { Tiles } from "./lib/tiles.ts";
import { PhotosTv } from "./lib/view.tsx";

/** A window's size where it is one (a checkout on a desktop): a TV's shell fills the screen with it. */
const PHOTOS_SIZE = { width: 960, height: 540 } as const;
const PHOTOS_LEAST = { width: 640, height: 360 } as const;

if (import.meta.main) {
  const args = parseArgs(Bun.argv.slice(2));
  const home = process.env.HOME || homedir();
  const pictures = userDirs().find((dir) => dir.name === "PICTURES")?.path ?? `${home}/Pictures`;
  const mime = systemMimeIndex();
  const read = async (folder: string) => (await readFolder(folder, mime)).items;
  const copies = cacheRoot(process.env, home, "photos");
  pruneCache(copies);
  const made = systemCopies(copies, existsSync);
  let running: RunningApp | null = null;
  const said = (error: unknown): void => console.error("dev.dashi.photos: the screen couldn't be kept on:", error);
  const photos = new TvPhotos(
    {
      albums: () => findAlbums(pictures, basename(pictures), read),
      pictures: async (folder) => picturesOf(await read(folder)),
      shown: shownWith(made),
      // The portal's Inhibit, which the shell answers: the screen neither dims nor turns off while a slideshow plays.
      awake: (on) => void running?.host.desktop?.preventIdleSleep(on).catch(said),
      leave: () => (args.path ? running?.quit() : running?.minimize()),
    },
    args.path ? { folder: dirname(args.path), name: basename(dirname(args.path)), path: args.path } : null,
  );
  running = runApp(
    { id: "dev.dashi.photos", title: "Photos", size: PHOTOS_SIZE, minSize: PHOTOS_LEAST, host: args.host ?? process.env.DASHI_METAL_HOST ?? METAL_HOST },
    <PhotosTv photos={photos} tiles={new Tiles(made)} folder={tilde(pictures, home)} />,
  );
  // Put away, or behind the home (the TV button), a slideshow ends and the screen may rest; in front again, the
  // albums are the disk's.
  running.host.onEvent((event) => {
    if (event.type === "visibility") photos.seen(event.visible);
    else if (event.type === "active") photos.seen(event.active);
  });
}
