/**
 * Icons as files the Metal host draws (design.html IC-5: "two baked pictures per icon, off and on, for each mode"):
 * each look's SVG is written once to the cache (`dashi/icons`, named by what it shows and its markup's hash, so a new
 * drawing is a new file) and its path kept, as file-icons.ts does for files. The host rasterizes each once and keeps
 * it; cross-fading two of them (off and on) costs nothing per frame.
 */

import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cacheHome } from "../files/xdg.ts";
import { drawingOf, iconSvg } from "./pictures.ts";
import { dashicon, GENERIC, ICONS_DIR } from "./set.ts";
import type { IconLook } from "./types.ts";

const SUFFIX = ".dashicon";

/** The path that names Dashi's icon `key` wherever an app's icon is a path (an `App`'s `icon`, a notification's). */
export const dashiconPath = (key: string): string => `${ICONS_DIR}${key}${SUFFIX}`;

/** The key of a path `dashiconPath` made, or null for any other picture. */
export function dashiconKey(path: string): string | null {
  if (!path.startsWith(ICONS_DIR) || !path.endsWith(SUFFIX)) return null;
  const key = path.slice(ICONS_DIR.length, -SUFFIX.length);
  return /^[a-z0-9-]+$/.test(key) ? key : null;
}

const written = new Map<string, string>();

/**
 * An SVG picture written once to the cache's `dashi/icons` (named `name` and its markup's hash, so a new drawing is a
 * new file), and its path: an icon's, or a lamp's (Andon). An unwritable cache leaves it missing, never the surface.
 */
export function pictureFile(name: string, markup: string, cacheDir: string = cacheHome()): string {
  const dir = join(cacheDir, "dashi", "icons");
  const path = join(dir, `${name}-${Bun.hash(markup).toString(36)}.svg`);
  if (written.has(path)) return path;
  try {
    if (!existsSync(path)) {
      mkdirSync(dir, { recursive: true });
      // Another process may read it meanwhile: it appears whole or not at all.
      const partial = `${path}.${process.pid}.tmp`;
      writeFileSync(partial, markup);
      renameSync(partial, path);
    }
  } catch {
    // Left missing: the host draws nothing there (AppIcon draws the generic icon for a picture it can't draw).
  }
  written.set(path, path);
  return path;
}

const looks = new Map<string, string>();

/** Where the picture of icon `key` in `look` is on disk, written the first time it is asked for. */
export function iconFile(key: string, look: IconLook, cacheDir: string = cacheHome()): string {
  const { drawing, side } = drawingOf(look);
  const memo = `${cacheDir}\n${key}-${look.mode}-${look.host}-${look.lit}-${drawing}-${side}`;
  const known = looks.get(memo);
  if (known) return known;
  const icon = dashicon(key) ?? dashicon(GENERIC);
  if (!icon) return "";
  const path = pictureFile(`${icon.key}-${look.mode}-${look.host}-${look.lit ? "on" : "off"}-${drawing}-${side}`, iconSvg(icon, look), cacheDir);
  looks.set(memo, path);
  return path;
}
