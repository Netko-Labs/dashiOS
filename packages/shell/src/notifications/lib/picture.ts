/**
 * A notification's picture sent as pixels (the `image-data` hint, `(iiibiiay)`: width, height, rowstride, alpha,
 * bits per sample, channels, bytes), checked, made small (it shows as a 72 × 46 thumbnail, D1576) and saved as a
 * PNG in the person's cache, so the card draws it by its path as it does an `image-path`. Each is named by a hash
 * of its pixels, so an app that sends the same picture again reuses the file; files older than the history's seven
 * days are pruned at start.
 */

import { mkdirSync, readdirSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { KEEP_DAYS_MS } from "./keep.ts";

export interface RawPicture {
  width: number;
  height: number;
  rowstride: number;
  channels: 3 | 4;
  data: Uint8Array;
}

/** The longest side a saved picture keeps: enough for the thumbnail at any scale. */
const MOST_SIDE = 256;
/** The largest picture read at all. */
const MOST_PIXELS = 4096 * 4096;

const int = (value: unknown): number | null => (typeof value === "number" && Number.isInteger(value) ? value : null);

/** The hint's struct as a picture, or null when it doesn't add up (8 bits a sample, 3 or 4 channels, enough bytes). */
export function readPicture(value: unknown): RawPicture | null {
  if (!Array.isArray(value) || value.length !== 7) return null;
  const [width, height, rowstride, , bits, channels] = value.slice(0, 6).map(int);
  const data = value[6];
  if (width == null || height == null || rowstride == null || bits !== 8 || (channels !== 3 && channels !== 4)) return null;
  if (!(data instanceof Uint8Array) || width < 1 || height < 1 || width * height > MOST_PIXELS || rowstride < width * channels) return null;
  if (data.length < rowstride * (height - 1) + width * channels) return null;
  return { width, height, rowstride, channels, data };
}

/** The picture scaled to fit `MOST_SIDE` (nearest pixel: it is drawn small), as rows of RGBA. */
export function shrink(picture: RawPicture): { width: number; height: number; rgba: Uint8Array } {
  const scale = Math.min(1, MOST_SIDE / Math.max(picture.width, picture.height));
  const width = Math.max(1, Math.round(picture.width * scale));
  const height = Math.max(1, Math.round(picture.height * scale));
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const from = Math.min(picture.height - 1, Math.floor(y / scale)) * picture.rowstride;
    for (let x = 0; x < width; x++) {
      const at = from + Math.min(picture.width - 1, Math.floor(x / scale)) * picture.channels;
      const to = (y * width + x) * 4;
      rgba[to] = picture.data[at] ?? 0;
      rgba[to + 1] = picture.data[at + 1] ?? 0;
      rgba[to + 2] = picture.data[at + 2] ?? 0;
      rgba[to + 3] = picture.channels === 4 ? (picture.data[at + 3] ?? 0) : 255;
    }
  }
  return { width, height, rgba };
}

function chunk(type: string, body: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + body.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, body.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(body, 8);
  view.setUint32(8 + body.length, Bun.hash.crc32(out.subarray(4, 8 + body.length)));
  return out;
}

/** RGBA rows as a PNG file's bytes. */
export function encodePng(width: number, height: number, rgba: Uint8Array): Uint8Array {
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, 6, 0, 0, 0], 8);
  const rows = new Uint8Array(height * (width * 4 + 1));
  for (let y = 0; y < height; y++) rows.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", deflateSync(rows)), chunk("IEND", new Uint8Array())];
  const png = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    png.set(part, at);
    at += part.length;
  }
  return png;
}

/** Where the pictures go: `$XDG_CACHE_HOME/dashi/notification-pictures`. */
export function picturesDir(env: Record<string, string | undefined> = process.env): string {
  return join(env.XDG_CACHE_HOME || join(env.HOME || homedir(), ".cache"), "dashi", "notification-pictures");
}

/** Saves the picture small, as a PNG; its path, or "" when it could not be written. */
export function savePicture(picture: RawPicture, dir: string = picturesDir()): string {
  const small = shrink(picture);
  const path = join(dir, `${Bun.hash(small.rgba).toString(16)}-${small.width}x${small.height}.png`);
  try {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    writeFileSync(path, encodePng(small.width, small.height, small.rgba), { mode: 0o600 });
    return path;
  } catch (error) {
    console.error("dashi-shell: could not keep a notification's picture:", error instanceof Error ? error.message : error);
    return "";
  }
}

/** Takes away the pictures older than the history keeps. */
export function prunePictures(now: number, dir: string = picturesDir()): void {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of names) {
    const path = join(dir, name);
    try {
      if (name.endsWith(".png") && now - statSync(path).mtimeMs > KEEP_DAYS_MS) unlinkSync(path);
    } catch {}
  }
}
