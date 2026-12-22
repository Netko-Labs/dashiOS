/**
 * Dashi's file and folder icons (design.html IC-2): one recipe for every
 * place a file shows (Files, the chooser, a drag). A document is a page with
 * a folded corner, milk in Light and smoke in Dark, with its category's
 * mark in that category's Ristretto colour (D853: its Light tone by day, its
 * Dark tone by night), as the Mochi frames draw them: text three lavender
 * lines, code two green chevrons, a spreadsheet green blocks, a PDF a pink
 * "PDF" label (white words on its fill, CO-14); a type with no category gets
 * a blank page and its extension as a label (file-icon.tsx draws the label).
 * A folder is blue, Files' own: its back and tab, a sheet tucked in, its
 * front; a special folder (Documents, Downloads…) carries the sidebar's glyph
 * for it as an emblem. The pictures are SVG documents built here and written
 * once to the cache, so an Image (and a drag) can show them; no icon theme is
 * mixed in.
 */

import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { FILE_ICONS, type FileIconColors, ON_COLOUR, toneOf } from "@dashios/ui";
import { type Category, cacheHome, categoryOf, INODE_DIRECTORY } from "../../files/index.ts";
import { sidebarGlyph } from "../glyphs.ts";
import type { GlyphName } from "../location.ts";

/** The emblems a special folder can carry: the sidebar's glyph for it. */
export type Emblem = Extract<GlyphName, "home" | "desktop" | "documents" | "downloads" | "pictures" | "music" | "videos">;

/** A document's own mark, where its category's would say less: a PDF's label, a spreadsheet's blocks. */
export type PageMark = "pdf" | "sheet";

export type IconKind = { folder: true; emblem?: Emblem } | { folder: false; category: Exclude<Category, "folder">; mark?: PageMark };

/** Colors for one appearance (@dashios/ui FILE_ICONS). */
export type IconInk = FileIconColors;

export const LIGHT_INK: IconInk = FILE_ICONS.light;

export const DARK_INK: IconInk = FILE_ICONS.dark;

/** The 16-unit glyphs drawn on a page, stroked in the category's colour (@dashios/ui FILE_COLOURS, by mode: `glyphs`). */
const PAGE_GLYPHS: Readonly<Record<Exclude<Category, "folder" | "other">, string>> = {
  image: '<rect x="2" y="3" width="12" height="10" rx="1.6"/><circle cx="5.6" cy="6.2" r="1.1"/><path d="M2.6 11.6l3.6-3.4 2.6 2.4 2-1.8 2.6 2.4"/>',
  audio: '<path d="M6.2 11.6V3.6l6.4-1.4v8"/><circle cx="4.6" cy="11.8" r="1.8"/><circle cx="11" cy="10.4" r="1.8"/>',
  video: '<rect x="1.8" y="3.4" width="12.4" height="9.2" rx="1.6"/><path d="M6.6 6l3.4 2-3.4 2z"/>',
  archive:
    '<rect x="3" y="1.8" width="10" height="12.4" rx="1.6"/><path d="M8 2v1.6M8 5v1.6M8 8v1.4"/><rect x="6.8" y="9.6" width="2.4" height="2.6" rx=".6"/>',
  code: '<path d="M6 4.2L2.4 8L6 11.8M10 4.2L13.6 8L10 11.8" stroke-width="2"/>',
  text: '<path d="M2.4 5h11.2M2.4 8.2h11.2M2.4 11.4h6.4" stroke-width="2"/>',
  document: '<path d="M2.6 3.4h7M2.6 6.8h10.8M2.6 9.6h10.8M2.6 12.4h10.8"/>',
};

const gradient = (id: string, [top, bottom]: [string, string]): string =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>`;

/** A glyph's SVG template is drawn in black and tinted where it is used: its ink, found to be replaced. */
const TEMPLATE_INK = /#000\b/g;

/** The spreadsheet's four blocks, on the 16 grid, filled in its colour. */
const SHEET_BLOCKS =
  '<rect x="2.6" y="3.4" width="4.8" height="4" rx="1"/><rect x="8.6" y="3.4" width="4.8" height="4" rx="1"/><rect x="2.6" y="8.6" width="4.8" height="4" rx="1"/><rect x="8.6" y="8.6" width="4.8" height="4" rx="1"/>';

/** A page's mark: its category's glyph stroked in its colour, a spreadsheet's blocks, a PDF's label. */
function pageMark(kind: Extract<IconKind, { folder: false }>, ink: IconInk, dark: boolean): string {
  if (kind.mark === "pdf") {
    const label = toneOf("pink", dark).fill;
    return `<rect x="20" y="31" width="24" height="15" rx="4" fill="${label}"/><text x="32" y="42.2" text-anchor="middle" font-family="Inter, sans-serif" font-weight="700" font-size="9" fill="${ON_COLOUR}">PDF</text>`;
  }
  if (kind.mark === "sheet") return `<g transform="translate(21 27) scale(1.5)" fill="${toneOf("green", dark).mark}">${SHEET_BLOCKS}</g>`;
  if (kind.category === "other") return "";
  return `<g transform="translate(21 27) scale(1.5)" fill="none" stroke="${ink.glyphs[kind.category]}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${PAGE_GLYPHS[kind.category]}</g>`;
}

/** A sidebar glyph's drawing, recolored and placed: its strokes and fills in `color`. */
function emblemMarkup(name: Emblem, color: string): string {
  const inner = /<svg[^>]*>([\s\S]*)<\/svg>/.exec(sidebarGlyph(name))?.[1] ?? "";
  return `<g transform="translate(22 26) scale(1.25)">${inner.replace(TEMPLATE_INK, color)}</g>`;
}

/** The SVG document for an icon in one appearance (64 units square). */
export function iconMarkup(kind: IconKind, ink: IconInk): string {
  const open = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">';
  if (kind.folder) {
    return [
      open,
      `<defs>${gradient("b", ink.folderBack)}${gradient("f", ink.folderFront)}</defs>`,
      '<path d="M6 14a4 4 0 0 1 4-4h14l6 6h24a4 4 0 0 1 4 4v28a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z" fill="url(#b)"/>',
      // The sheet tucked in it, as Files' own icon has.
      `<rect x="11" y="18" width="42" height="10" rx="2.5" fill="${ON_COLOUR}" fill-opacity="${ink === DARK_INK ? 0.86 : 1}"/>`,
      '<path d="M6 24a4 4 0 0 1 4-4h44a4 4 0 0 1 4 4v24a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z" fill="url(#f)"/>',
      kind.emblem ? emblemMarkup(kind.emblem, ink.emblem) : "",
      "</svg>",
    ].join("");
  }
  const glyph = pageMark(kind, ink, ink === DARK_INK);
  return [
    open,
    `<defs>${gradient("p", ink.page)}</defs>`,
    `<path d="M14 6a3 3 0 0 1 3-3h22l13 13v42a3 3 0 0 1-3 3H17a3 3 0 0 1-3-3z" fill="url(#p)" stroke="${ink.edge}"/>`,
    `<path d="M39 3v10a3 3 0 0 0 3 3h10z" fill="${ink.fold}"/>`,
    glyph,
    "</svg>",
  ].join("");
}

/** Spreadsheets' MIME types: OpenDocument's, Excel's, Numbers'. */
const SPREADSHEET = /spreadsheet|ms-excel|numbers/;

/** What kind of icon an item gets. */
export function iconKind(item: { kind: string; mime: string }, emblem?: Emblem): IconKind {
  if (item.kind === "folder" || item.mime === INODE_DIRECTORY) return emblem ? { folder: true, emblem } : { folder: true };
  const category = categoryOf(item.mime);
  const page = { folder: false as const, category: category === "folder" ? ("other" as const) : category };
  if (item.mime === "application/pdf") return { ...page, mark: "pdf" };
  return SPREADSHEET.test(item.mime) ? { ...page, mark: "sheet" } : page;
}

const kindKey = (kind: IconKind): string =>
  kind.folder ? `folder${kind.emblem ? `-${kind.emblem}` : ""}` : `${kind.category}${kind.mark ? `-${kind.mark}` : ""}`;

const written = new Map<string, string>();

/** Where the icon's picture is on disk, written there the first time it is asked for (the cache's `dashi/file-icons`). */
export function iconFile(kind: IconKind, dark: boolean, cacheDir: string = cacheHome()): string {
  const markup = iconMarkup(kind, dark ? DARK_INK : LIGHT_INK);
  const name = `${kindKey(kind)}-${dark ? "dark" : "light"}-${Bun.hash(markup).toString(36)}.svg`;
  const dir = join(cacheDir, "dashi", "file-icons");
  const path = join(dir, name);
  const known = written.get(path);
  if (known) return known;
  try {
    if (!existsSync(path)) {
      mkdirSync(dir, { recursive: true });
      // Another window may read it meanwhile: it appears whole or not at all.
      const partial = `${path}.${process.pid}.tmp`;
      writeFileSync(partial, markup);
      renameSync(partial, path);
    }
  } catch {
    // An unwritable cache leaves the picture missing, never the listing.
  }
  written.set(path, path);
  return path;
}
