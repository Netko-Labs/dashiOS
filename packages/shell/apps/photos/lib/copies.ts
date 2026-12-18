/**
 * The copies Photos draws in place of a picture's own file, made by ImageMagick (src/shared/pictures) and kept in
 * Photos' cache, named by the file's path, time and size, so a changed picture gets new ones: a tile's, small and
 * upright, and a screen's, upright and no larger than a 4K screen. What a file is comes from its first bytes, never
 * its name. This is the seam tests swap.
 */

import type { Format } from "../../../src/shared/files/kinds.ts";
import {
  CONVERT_MEMORY_MIB,
  CONVERT_TIMEOUT_MS,
  cacheFile,
  cacheKey,
  ensureCache,
  fittedJpegArgs,
  HEADER_BYTES,
  haveTool,
  partialName,
  publish,
  runTool,
  tileJpegArgs,
} from "../../../src/shared/pictures/index.ts";

/** A 4K screen's pixels: a screen's copy is made no larger. */
export const SCREEN_PIXELS = 3840 * 2160;
/** A tile's copy: as large as a tile is drawn on a 4K screen (164 by 108 points of 4 pixels). */
export const TILE_PIXELS = { width: 656, height: 432 } as const;

export type Copy = "screen" | "tile";

/** A picture as its copies are named by: its file as it is now. */
export interface Stamped {
  path: string;
  mtime: number;
  size: number;
}

export interface CopyNeeds {
  /** Photos' cache folder. */
  root: string;
  head: (path: string) => Promise<Uint8Array>;
  exists: (path: string) => boolean;
  /** Makes `out`, whole or not at all, from the picture at `path`. Null without ImageMagick. */
  make: ((copy: Copy, format: Format, path: string, out: string) => Promise<boolean>) | null;
}

/** Where a picture's copy is kept. */
export const copyFile = (root: string, copy: Copy, picture: Stamped): string =>
  cacheFile(
    root,
    cacheKey({ path: picture.path, mtimeMs: picture.mtime, size: picture.size }, copy === "tile" ? `tile:${TILE_PIXELS.width}` : `fit:${SCREEN_PIXELS}`),
    "jpg",
  );

/** ImageMagick with the picture on its standard input, under the limits every run has; the copy is renamed into place when whole. */
async function make(root: string, copy: Copy, format: Format, path: string, out: string): Promise<boolean> {
  ensureCache(root);
  const partial = partialName(out);
  const args = copy === "tile" ? tileJpegArgs(format, TILE_PIXELS.width, TILE_PIXELS.height, partial) : fittedJpegArgs(format, SCREEN_PIXELS, partial);
  if (!args) return false;
  const made = await runTool(args, { timeoutMs: CONVERT_TIMEOUT_MS, memoryMiB: CONVERT_MEMORY_MIB, input: Bun.file(path) });
  if (!made.ok || !(await Bun.file(partial).exists())) return false;
  publish(partial, out);
  return true;
}

export function systemCopies(root: string, exists: (path: string) => boolean): CopyNeeds {
  return {
    root,
    head: async (path) => new Uint8Array(await Bun.file(path).slice(0, HEADER_BYTES).arrayBuffer()),
    exists,
    make: haveTool("magick") ? (copy, format, path, out) => make(root, copy, format, path, out) : null,
  };
}
