/**
 * Icons as files the Metal host draws (design.html IC-5: one still picture per icon for each mode, D1410): each look's
 * SVG is written once to the cache (`dashi/icons`, named by what it shows and its markup's hash, so a new drawing is a
 * new file) and its path kept, as file-icons.ts does for files. The host rasterizes each once and keeps it.
 */

import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cacheHome } from "../files/xdg.ts";
import { drawingOf, edgeUnits, iconSvg, showsDate } from "./pictures.ts";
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
 * new file), and its path. An unwritable cache leaves it missing, never the surface.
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
  const icon = dashicon(key) ?? dashicon(GENERIC);
  if (!icon) return "";
  // Calendar's picture is the day's (IC2-7): a new day is a new file.
  const dated = showsDate(icon) ? { ...look, day: look.day ?? new Date().getDate() } : look;
  // By night a v2 tile's edge is drawn for the side it is shown at (IC2-8): each side its own file.
  const edged = icon.system === "v2" && edgeUnits(drawing, look) > 0 ? `-e${look.deviceSide}` : "";
  const name = `${icon.key}-${look.mode}-${look.host}-${drawing}-${side}${edged}${dated.day === undefined ? "" : `-d${dated.day}`}`;
  const memo = `${cacheDir}\n${key}-${name}`;
  const known = looks.get(memo);
  if (known) return known;
  const path = pictureFile(name, iconSvg(icon, dated), cacheDir);
  looks.set(memo, path);
  return path;
}
