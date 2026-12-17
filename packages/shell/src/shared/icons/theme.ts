/**
 * Dashi's icons as an installed icon theme (design.html IC-4, IC-6, IC-7), so GTK and Qt apps (an Open With list, a
 * file chooser, KDE's launcher) show them as the shell does: hicolor's PNGs, each named by its file's id
 * (`dev.dashi.files`), the 16 from its own 16 px drawing, 22 to 32 from its 32, 48 and up from the 1024 tile on its
 * square, by day and off (the theme has no Dark and no running); and the symbolic as it is. `spin/build-rpms` bakes
 * them (`bin/dashi-icons.ts bake`), resvg drawing each SVG as the Metal host would. An icons v2 file is baked the same
 * way from its own drawings; Calendar's date is the day it was baked (the theme is a still picture).
 */

import { join } from "node:path";
import { smallSvg } from "./lib/small.ts";
import { tileSvg } from "./lib/tile.ts";
import { v2SmallSvg, v2TileSvg } from "./lib/v2-tile.ts";
import type { Dashicon } from "./types.ts";

/** hicolor's sizes the theme fills (px). */
export const THEME_SIZES = [16, 22, 24, 32, 48, 64, 96, 128, 256, 512] as const;

/** One picture to draw: its SVG, the PNG it becomes and its width. */
export interface ThemeJob {
  svg: string;
  /** The PNG's path under the theme's root (`hicolor/48x48/apps/dev.dashi.files.png`). */
  png: string;
  px: number;
}

/** The SVG an icon is drawn from at `px` in the theme. */
export function themeSvg(icon: Dashicon, px: number): string {
  if (icon.system === "v2")
    return px <= 16 ? v2SmallSvg(icon, 16, "light", px) : px <= 32 ? v2SmallSvg(icon, 32, "light", px) : v2TileSvg(icon, "light", px, 0);
  if (px <= 16) return smallSvg(icon, 16, "light", px);
  if (px <= 32) return smallSvg(icon, 32, "light", px);
  return tileSvg(icon, "light", "solid", px, 0);
}

/** Every PNG one icon has in the theme. */
export function themeJobs(icon: Dashicon): ThemeJob[] {
  return THEME_SIZES.map((px) => ({ svg: themeSvg(icon, px), png: join("hicolor", `${px}x${px}`, "apps", `${icon.id}.png`), px }));
}

/** Where its symbolic goes in the theme (GTK's `-symbolic`, recoloured by the app that shows it). */
export const symbolicPath = (icon: Dashicon): string => join("hicolor", "symbolic", "apps", `${icon.id}-symbolic.svg`);
