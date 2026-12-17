/**
 * The way out of the generator: sRGB bytes written as lossless WebP (the dither and true black kept exactly) through
 * ImageMagick, the only tool it needs besides Bun; the pictures Settings shows (a still of each look, and Dashi's tile:
 * its Light look on the left, its Dark look on the right).
 */

import { spawnSync } from "node:child_process";
import { renameSync, rmSync, writeFileSync } from "node:fs";
import { shrink, type Window } from "./image.ts";

/** Writes `rgb` (`width` × `height` sRGB bytes) to `path` as a lossless WebP. */
export function writeWebp(rgb: Uint8Array, width: number, height: number, path: string): void {
  const header = new TextEncoder().encode(`P6\n${width} ${height}\n255\n`);
  const ppm = new Uint8Array(header.length + rgb.length);
  ppm.set(header);
  ppm.set(rgb, header.length);
  // An interrupted encoder must never truncate a master or leave half a print installed.
  const temporary = `${path}.${process.pid}.ppm`;
  const output = `${temporary}.webp`;
  try {
    writeFileSync(temporary, ppm);
    const args = [temporary, "-strip", "-define", "webp:lossless=true", "-define", "webp:method=6", "-define", "webp:exact=true", "-quality", "100", output];
    const result = spawnSync("magick", args);
    if (result.error) throw new Error(`ImageMagick is needed to write ${path} (magick): ${result.error.message}`);
    if (result.status !== 0) throw new Error(`magick could not write ${path}: ${result.stderr.toString()}`);
    renameSync(output, path);
  } finally {
    rmSync(temporary, { force: true });
    rmSync(output, { force: true });
  }
}

/** A still for Settings' hero and the Displays pane: the whole picture, 400 × 250 (200 × 125 points at 2×). */
export const STILL = { width: 400, height: 250 } as const;
/** Dashi's tile in Settings › Wallpaper: 300 × 188 (150 × 94 points at 2×). */
export const TILE = { width: 300, height: 188 } as const;

/** How a wallpaper's tile is cut (design.html WP-3): where its Light half ends, and the part of each look it shows. */
export interface TileCut {
  split: number;
  light: Window;
  dark: Window;
}

/**
 * Two looks side by side in one tile: the Light look's window from the left edge to `split` (a fraction of the
 * tile's width), the Dark look's after it, both at the tile's height.
 */
export function splitTile(light: Uint8Array, dark: Uint8Array, width: number, height: number, cut: TileCut): Uint8Array {
  const leftWidth = Math.round(TILE.width * cut.split);
  const rightWidth = TILE.width - leftWidth;
  const left = shrink(light, width, height, leftWidth, TILE.height, cut.light);
  const right = shrink(dark, width, height, rightWidth, TILE.height, cut.dark);
  const out = new Uint8Array(TILE.width * TILE.height * 3);
  for (let y = 0; y < TILE.height; y++) {
    out.set(left.subarray(y * leftWidth * 3, (y + 1) * leftWidth * 3), y * TILE.width * 3);
    out.set(right.subarray(y * rightWidth * 3, (y + 1) * rightWidth * 3), (y * TILE.width + leftWidth) * 3);
  }
  return out;
}
