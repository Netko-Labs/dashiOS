/**
 * The folder of an open picture, for stepping through it and for the page
 * strip's filmstrip: its pictures listed once, off the UI thread, and listed
 * again when the folder changes (a watch on it); and each picture's small
 * copy, made when its row comes into the strip (ImageMagick, cached) and
 * turned as Preview shows the picture (its kept rotation), or the picture
 * itself when it is small enough to draw as it is. A made copy tells the
 * strip the picture's shape, so a panorama's row is a band, not a 4:3 slot.
 */

import { existsSync, type FSWatcher, watch } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { FORMATS, formatFromName } from "../../../src/shared/files/kinds.ts";
import { cacheFile, cacheKey, partialName, publish } from "../../../src/shared/pictures/cache.ts";
import { CONVERT_MEMORY_MIB, thumbnailArgs } from "../../../src/shared/pictures/convert.ts";
import { HEADER_BYTES, jpegOrientation, readSize, swapsSides } from "../../../src/shared/pictures/dimensions.ts";
import { type RunOptions, type RunResult, runTool } from "../../../src/shared/pictures/tools.ts";
import { orderSiblings } from "./siblings.ts";

/** How long a burst of changes in the folder settles before it is listed again (ms): a timer, not a motion. */
const RELIST_MS = 300;

/** A folder this large is listed up to here; the rest is not reachable with the arrow keys. */
const MAX_ENTRIES = 20_000;
/** A picture drawn as its own thumbnail when ImageMagick can't make one: at most this many bytes. */
const DRAWN_AS_IS_BYTES = 12 * 1024 * 1024;
const WORKERS = 2;
const THUMB_TIMEOUT_MS = 20_000;

/** The pictures in `dir`, in the order a person reads them; empty when it can't be read. */
export async function listPictures(dir: string): Promise<string[]> {
  try {
    return orderSiblings((await readdir(dir)).slice(0, MAX_ENTRIES), "image");
  } catch {
    return [];
  }
}

/** A picture's shape (height over width) from its header, upright; null when the header says nothing. */
export async function shapeOf(path: string): Promise<number | null> {
  const format = formatFromName(path);
  if (!format) return null;
  try {
    const head = new Uint8Array(await Bun.file(path).slice(0, HEADER_BYTES).arrayBuffer());
    const size = readSize(format, head);
    if (!size) return null;
    return format === "jpeg" && swapsSides(jpegOrientation(head)) ? size.width / size.height : size.height / size.width;
  } catch {
    return null;
  }
}

export interface FolderOptions {
  root: string;
  magick: boolean;
  onChange: () => void;
  run?: (argv: readonly string[], options: RunOptions) => Promise<RunResult>;
  /** The quarter turns Preview keeps for a picture (memory.ts); none when not given. */
  turnsFor?: (path: string, file: { size: number; mtimeMs: number }) => number;
  /** Watches a folder; returns the way to stop. */
  watchDir?: (dir: string, onChange: () => void) => () => void;
}

function watchFolder(dir: string, onChange: () => void): () => void {
  let watcher: FSWatcher | null = null;
  try {
    watcher = watch(dir, { persistent: false }, () => onChange());
    watcher.on("error", () => watcher?.close());
  } catch {
    // Not watchable (a network mount): it is listed again when a file there is opened.
  }
  return () => watcher?.close();
}

export class Folder {
  dir = "";
  files: string[] = [];
  private readonly thumbs = new Map<string, string>();
  private readonly shaped = new Map<string, number>();
  private readonly failed = new Set<string>();
  /** Thumbnails shown until their remade copy (turned since) replaces them. */
  private readonly stale = new Set<string>();
  private queue: string[] = [];
  private workers = 0;
  private stopWatching: () => void = () => {};
  private listing = 0;
  private readonly run: NonNullable<FolderOptions["run"]>;

  constructor(private readonly options: FolderOptions) {
    this.run = options.run ?? runTool;
  }

  /** The thumbnails made so far, by name. */
  get thumbnails(): ReadonlyMap<string, string> {
    return new Map(this.thumbs);
  }

  /** The shapes (height over width) the thumbnails made so far tell, by name. */
  get shapes(): ReadonlyMap<string, number> {
    return new Map(this.shaped);
  }

  /** Show this folder: listed now if it is a new one (or `again`), watched while it is shown. */
  async show(dir: string, again = false): Promise<void> {
    if (dir === this.dir && !again) return;
    if (dir !== this.dir) {
      this.stopWatching();
      this.thumbs.clear();
      this.shaped.clear();
      this.failed.clear();
      this.stale.clear();
      this.queue = [];
      this.dir = dir;
      this.files = [];
      let timer: ReturnType<typeof setTimeout> | null = null;
      // A burst of changes (a copy of many files) is listed once.
      this.stopWatching = (this.options.watchDir ?? watchFolder)(dir, () => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => void this.show(dir, true), RELIST_MS);
      });
    }
    const listing = ++this.listing;
    const files = await listPictures(dir);
    if (listing !== this.listing || dir !== this.dir) return;
    this.files = files;
    this.options.onChange();
  }

  /** No folder (a PDF is open, or nothing). */
  hide(): void {
    this.stopWatching();
    this.stopWatching = () => {};
    this.dir = "";
    this.files = [];
    this.queue = [];
    this.listing++;
  }

  private needs(name: string): boolean {
    return (!this.thumbs.has(name) || this.stale.has(name)) && !this.failed.has(name);
  }

  /** The strip's rows that need a thumbnail, the most wanted first. */
  want(names: readonly string[]): void {
    this.queue = names.filter((name) => this.needs(name));
    while (this.workers < WORKERS && this.queue.length > 0) {
      this.workers++;
      void this.work(this.dir).finally(() => {
        this.workers--;
      });
    }
  }

  private async work(dir: string): Promise<void> {
    while (dir === this.dir) {
      const name = this.queue.shift();
      if (name === undefined) return;
      if (!this.needs(name)) continue;
      const made = await this.thumbnail(join(dir, name));
      const shape = made ? await shapeOf(made) : null;
      if (dir !== this.dir) return;
      this.stale.delete(name);
      if (made) this.thumbs.set(name, made);
      else if (!this.thumbs.has(name)) this.failed.add(name);
      if (shape !== null) this.shaped.set(name, shape);
      this.options.onChange();
    }
  }

  /** A picture was turned: its thumbnail is made again (the old one shows meanwhile). */
  turned(name: string): void {
    if (!this.files.includes(name)) return;
    this.failed.delete(name);
    if (this.thumbs.has(name)) this.stale.add(name);
    this.want([name, ...this.queue]);
  }

  private async thumbnail(path: string): Promise<string | null> {
    const format = formatFromName(path);
    if (!format) return null;
    let info: { size: number; mtimeMs: number };
    try {
      info = await stat(path);
    } catch {
      return null;
    }
    const native = FORMATS[format].native && format !== "gif";
    // The file itself, when no thumbnail can be made; one the host cannot draw after all (a TIFF named .png) gets the empty frame where it is drawn (strip.tsx).
    const asItIs = (): string | null => (native && info.size <= DRAWN_AS_IS_BYTES ? path : null);
    if (!this.options.magick || !thumbnailArgs(format, "")) return asItIs();
    const turns = this.options.turnsFor?.(path, info) ?? 0;
    const out = cacheFile(this.options.root, cacheKey({ path, mtimeMs: info.mtimeMs, size: info.size }, `strip:${turns}`), "png");
    if (existsSync(out)) return out;
    const partial = partialName(out);
    const args = thumbnailArgs(format, partial, turns);
    if (!args) return null;
    const result = await this.run(args, { timeoutMs: THUMB_TIMEOUT_MS, memoryMiB: CONVERT_MEMORY_MIB, input: Bun.file(path) });
    if (!result.ok || !existsSync(partial)) return asItIs();
    publish(partial, out);
    return out;
  }
}
