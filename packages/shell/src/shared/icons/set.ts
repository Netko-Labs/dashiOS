/**
 * Dashi's icons (design.html "The twenty-five"): one `.dashicon` folder each in `packages/shell/icons/`, read when first
 * asked for and kept. A file the reader refuses is said once on the log and drawn as the generic icon, never a blank.
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseDashicon } from "./format.ts";
import type { Dashicon } from "./types.ts";

/** The folder that holds the `.dashicon` files, with a trailing slash. */
export const ICONS_DIR = fileURLToPath(new URL("../../../icons/", import.meta.url));

/** The icon every app without one of its own wears (a window). */
export const GENERIC = "generic";

const read = new Map<string, Dashicon | null>();

/** `key.dashicon` from `dir`, parsed, or why not. */
export function loadDashicon(key: string, dir: string = ICONS_DIR): { icon: Dashicon } | { error: string } {
  const folder = join(dir, `${key}.dashicon`);
  let text: string;
  let symbolicSvg: string;
  try {
    text = readFileSync(join(folder, "icon.json"), "utf8");
    symbolicSvg = readFileSync(join(folder, "symbolic.svg"), "utf8");
  } catch (error) {
    return { error: `${key}.dashicon: ${error instanceof Error ? error.message : String(error)}` };
  }
  const parsed = parseDashicon(text, `${key}.dashicon/icon.json`);
  return parsed.ok ? { icon: { ...parsed.value, key, symbolicSvg } } : { error: parsed.error };
}

/** Dashi's icon `key`, or null when there is none (or it can't be read: said once). */
export function dashicon(key: string): Dashicon | null {
  const known = read.get(key);
  if (known !== undefined) return known;
  const loaded = existsSync(join(ICONS_DIR, `${key}.dashicon`)) ? loadDashicon(key) : null;
  if (loaded && "error" in loaded) console.error(`dashi-shell: icon ${loaded.error}`);
  const icon = loaded && "icon" in loaded ? loaded.icon : null;
  read.set(key, icon);
  return icon;
}

/** Every icon's key, from the folder (the files are the set). */
export function iconKeys(dir: string = ICONS_DIR): string[] {
  return readdirSync(dir)
    .filter((name) => name.endsWith(".dashicon"))
    .map((name) => name.slice(0, -".dashicon".length))
    .sort();
}

/** The name Dashi's icon `key` has in the installed icon theme (hicolor, `spin/`): its file's id, `dev.dashi.files`. */
export function themeNameOf(key: string): string | null {
  return dashicon(key)?.id ?? null;
}

let byThemeName: Map<string, string> | null = null;

/**
 * The key of the icon the installed theme names `name` (`dev.dashi.software` is Packages'), or null for any other. A
 * maker's app Dashi draws its own icon for is named by its app's id (`dev.netko.toasti` is Toasti's, IC-9): that wins
 * over the picture the app installs, wherever it is.
 */
export function keyOfThemeName(name: string): string | null {
  byThemeName ??= new Map(
    iconKeys().flatMap((key) => {
      const id = dashicon(key)?.id;
      return id ? [[id, key] as const] : [];
    }),
  );
  return byThemeName.get(name) ?? null;
}
