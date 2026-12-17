/** The seven Yuzu prints, personal pictures and videos, and their compositor requests (design.html WP-1). */

import { join } from "node:path";
import { isPhotoPath } from "../shared/settings/index.ts";
import { type LiveKeys, resolveLive } from "./live/choice.ts";

export const WALLPAPER_MODES = ["fill", "fit", "center"] as const;
export type WallpaperMode = (typeof WALLPAPER_MODES)[number];
export const DEFAULT_WALLPAPER_MODE: WallpaperMode = "fill";

export const isWallpaperMode = (value: unknown): value is WallpaperMode => WALLPAPER_MODES.some((mode) => mode === value);

export interface Bundled {
  id: string;
  title: string;
  /** The line under its tile in Settings (WP-3). */
  note: string;
}

/** In the order System Settings shows them; the first is the default. */
export const BUNDLED = [
  { id: "tidepool", title: "Tidepool", note: "Default" },
  { id: "cloud-ferry", title: "Cloud Ferry", note: "Gondola" },
  { id: "orchard", title: "Orchard", note: "White-eye" },
  { id: "starfisher", title: "Starfisher", note: "Humpback whale" },
  { id: "maple-current", title: "Maple Current", note: "Autumn stream" },
  { id: "firefly-station", title: "Firefly Station", note: "Rice fields" },
  { id: "saffron-bath", title: "Saffron Bath", note: "Capybara" },
] as const satisfies readonly Bundled[];

export type PrintId = (typeof BUNDLED)[number]["id"];
export const DEFAULT_WALLPAPER = "tidepool";

/** What Dashi shipped before Yuzu: a person on one of them is on the default now. */
export const RETIRED_WALLPAPERS: readonly string[] = ["dusk", "midnight", "dawn", "mist", "aurora", "mochi", "riso"];

/** The directory the wallpapers live in, next to the shell's sources. */
export const WALLPAPER_DIR: string = join(import.meta.dir, "..", "..", "wallpapers");

const BUNDLED_ID = /^[a-z][a-z0-9-]{0,31}$/;
/** What `appearance.wallpaper.path` may hold: a name (one Dashi ships, or shipped) or a photo's path. */
export const isWallpaperRef = (value: unknown): value is string => isPhotoPath(value) || (typeof value === "string" && BUNDLED_ID.test(value));

export const isBundled = (ref: string): ref is PrintId => BUNDLED.some((entry) => entry.id === ref);
/** Each print fills the screen with the same colours in every appearance. */
export const bundledPath = (id: string, dir: string = WALLPAPER_DIR): string => join(dir, `${id}.webp`);
/** A silent loop rendered from the same Blender scene as the still. */
export const loopPath = (id: string, dir: string = WALLPAPER_DIR): string => join(dir, `${id}.webm`);
/** One 400 × 250 crop for the grid, previews and lock clock. */
export const stillPath = (id: string, dir: string = WALLPAPER_DIR): string => join(dir, `${id}.still.webp`);

/** An empty choice selects the default print. */
export interface WallpaperChoice extends LiveKeys {
  mode: WallpaperMode;
  /** Dim personal photos in Dark Mode unless false. */
  follow?: boolean | undefined;
  /** Show on the lock screen: on unless false; off, the lock shows Dashi's default (wallpaper/lock.ts). */
  lockScreen?: boolean | undefined;
  /** Change every day (wallpaper/daily.ts): off unless true; `changedOn` is the day it last moved (YYYY-MM-DD). */
  daily?: boolean | undefined;
  changedOn?: string | undefined;
}

/** The ref a stored path comes to: a photo's path, or one of Dashi's own (anything else, or nothing, is the default). */
export function selectedRef(choice: Pick<WallpaperChoice, "path">): string {
  const { path } = choice;
  if (path !== undefined && isPhotoPath(path)) return path;
  return path !== undefined && isBundled(path) ? path : DEFAULT_WALLPAPER;
}

/** How much light a photo loses in Dark Mode when dimming is on (WP-1: a fifth). */
export const PHOTO_NIGHT_DIM = 0.2;

/** IPC `wallpaper`: a picture (a photo dimmed by night), or a video the compositor plays. */
export type WallpaperRequest = { path: string; mode: WallpaperMode; dim?: number } | { video: string; mode: WallpaperMode };

/** Only a personal photo can change brightness with Appearance. Prints always fill the screen. */
export function wallpaperRequest(choice: WallpaperChoice, dark: boolean, dir: string = WALLPAPER_DIR): WallpaperRequest {
  const live = resolveLive(choice);
  if (live.wallpaper.kind === "video") return { video: live.wallpaper.video, mode: choice.mode };
  const ref = selectedRef(choice);
  if (isBundled(ref)) {
    if (live.wallpaper.kind === "print") return { video: loopPath(ref, dir), mode: "fill" };
    return { path: bundledPath(ref, dir), mode: "fill" };
  }
  return dark && choice.follow !== false ? { path: ref, mode: choice.mode, dim: PHOTO_NIGHT_DIM } : { path: ref, mode: choice.mode };
}

/** With Show on the lock screen off, the lock always gets the static default. */
export function lockChoice(choice: WallpaperChoice): WallpaperChoice {
  return choice.lockScreen === false ? { mode: DEFAULT_WALLPAPER_MODE } : choice;
}

/** The lock reads the print preview, a personal photo, or the first frame of a personal video. */
export type WallpaperStill = { image: string } | { video: string };

export function wallpaperSource(choice: WallpaperChoice, dir: string = WALLPAPER_DIR): WallpaperStill {
  const live = resolveLive(choice);
  if (live.wallpaper.kind === "video") return { video: live.wallpaper.video };
  const ref = selectedRef(choice);
  return { image: isPhotoPath(ref) ? ref : stillPath(ref, dir) };
}

/** Settings can show a print or a photo directly. Personal videos have no separate preview. */
export function wallpaperStill(choice: WallpaperChoice, dir: string = WALLPAPER_DIR): string | null {
  const source = wallpaperSource(choice, dir);
  return "image" in source ? source.image : null;
}
