/**
 * How GTK apps that draw their own title bar look (libadwaita and GTK 4
 * apps: Files, Text Editor, Calculator; GTK 3 headerbars; Chromium-based
 * browsers where they follow the GTK theme): Dashi's colors (shared/appearance/gtk-colors.ts)
 * and Dashi's window buttons. Dashi's title bars paint the window's three
 * shapes asleep in ink (straight on the bar since D1450), the one reached lit in
 * error's red, warning's peach or success's green, each mode's tone, faint
 * while unfocused (M4, D1192, D840; comp's render/titlebar.rs: circle, bar,
 * rounded square); this ships the same look as the user's own GTK CSS, in a block
 * Dashi owns inside `~/.config/gtk-4.0/gtk.css` and
 * `~/.config/gtk-3.0/gtk.css` (the rules: gtk4-rules.ts, gtk3-rules.ts, and
 * the shapes they share, gtk-shapes.ts). Everything the person wrote outside
 * the block is left alone.
 *
 * The colors and the shapes answer Dark Mode themselves in GTK 4 (the file has
 * both modes); GTK 3 gets the mode in force. So the files are rewritten when
 * the mode or the corner radius changes and not otherwise, and nothing is
 * touched when the text is already what it should be. The markers keep their
 * first wording ("window buttons") so a block written by an earlier Dashi is
 * replaced, not joined by a second one.
 */

import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { DEFAULT_STYLE, type GtkStyle, gtk3Colors, gtk4Colors } from "../../shared/appearance/index.ts";
import { gtk3Pictures, gtk3Rules, PICTURES } from "./gtk3-rules.ts";
import { gtk4Rules } from "./gtk4-rules.ts";

export const BEGIN = "/* >>> dashi window buttons (managed by Dashi; edit outside this block) */";
export const END = "/* <<< dashi window buttons */";

export type GtkVersion = 3 | 4;

/** Dashi's block for one GTK major version, markers included, without a trailing newline. */
export function dashiBlock(version: GtkVersion, style: GtkStyle = DEFAULT_STYLE): string {
  const body =
    version === 4
      ? `${gtk4Colors(style.radius, style.accent)}\n${gtk4Rules()}`
      : `${gtk3Colors(style.dark, style.accent)}\n${gtk3Rules(style.dark ? "dark" : "light")}`;
  return `${BEGIN}\n${body}\n${END}`;
}

/**
 * `existing` with Dashi's block set to `block`: replaced where it is, or added
 * after the person's own CSS. A begin marker with no end (a hand-edited file)
 * is treated as the block running to the end of the file, so the file never
 * gains a second copy.
 */
export function withBlock(existing: string, block: string): string {
  const [before, after] = split(existing);
  return join3(before, block, after);
}

/** `existing` without Dashi's block (for turning the feature off). */
export function withoutBlock(existing: string): string {
  if (!existing.includes(BEGIN)) return existing;
  const [before, after] = split(existing);
  return join3(before, after);
}

/**
 * The text before and after Dashi's block (both trimmed), or all of it as
 * "before" when there is no block. NUL bytes go: a file a crash left
 * zero-filled is not CSS, and GTK would refuse all of it, Dashi's block too.
 */
function split(raw: string): [string, string] {
  const text = raw.replaceAll("\0", "");
  const start = text.indexOf(BEGIN);
  if (start === -1) return [text.trim(), ""];
  const endAt = text.indexOf(END, start);
  return [text.slice(0, start).trim(), endAt === -1 ? "" : text.slice(endAt + END.length).trim()];
}

/** The non-empty parts as paragraphs of a file that ends in a newline; empty when there are none. */
function join3(...parts: string[]): string {
  const kept = parts.filter((part) => part !== "");
  return kept.length === 0 ? "" : `${kept.join("\n\n")}\n`;
}

export interface FileOps {
  read: (path: string) => string | null;
  /** Writes through a symlink (dotfile managers), atomically where it can. */
  write: (path: string, text: string) => void;
}

export const realFiles: FileOps = {
  read(path) {
    try {
      return readFileSync(path, "utf8");
    } catch {
      return null;
    }
  },
  write(path, text) {
    const target = existsSync(path) ? realpathSync(path) : path;
    mkdirSync(dirname(target), { recursive: true });
    const temp = `${target}.dashi-${process.pid}`;
    writeFileSync(temp, text);
    renameSync(temp, target);
  },
};

/** Where GTK looks for the user's CSS (`g_get_user_config_dir`). */
export function gtkCssPath(version: GtkVersion, env: Readonly<Record<string, string | undefined>>, home: string): string {
  const config = env.XDG_CONFIG_HOME?.startsWith("/") ? env.XDG_CONFIG_HOME : join(home, ".config");
  return join(config, `gtk-${version}.0`, "gtk.css");
}

/** Writes `text` to `path` unless it is there already; whether it wrote. A file that can't be written is reported and skipped. */
function put(path: string, text: string, files: FileOps): boolean {
  if (files.read(path) === text) return false;
  try {
    files.write(path, text);
    return true;
  } catch (error) {
    console.error(`dashi-shell: could not write ${path}:`, error);
    return false;
  }
}

/**
 * Writes the block into both files when it is not already there as it should
 * be for `style`, and GTK 3's pictures beside its file (gtk3-rules.ts).
 * Returns the paths it changed. A file that cannot be written is reported and
 * skipped; GTK apps then keep their own buttons.
 */
export function syncGtkCss(style: GtkStyle, paths: Readonly<Record<GtkVersion, string>>, files: FileOps = realFiles): string[] {
  const changed: string[] = [];
  for (const version of [4, 3] as const) {
    const path = paths[version];
    if (put(path, withBlock(files.read(path) ?? "", dashiBlock(version, style)), files)) changed.push(path);
  }
  for (const [name, picture] of Object.entries(gtk3Pictures())) {
    const path = join(dirname(paths[3]), PICTURES, name);
    if (put(path, picture, files)) changed.push(path);
  }
  return changed;
}
