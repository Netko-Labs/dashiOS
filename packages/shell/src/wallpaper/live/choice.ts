/**
 * What `appearance.wallpaper` may say about a live wallpaper, checked the same way wherever the file is read
 * (settings/settings.ts for the shell, settings-app/store.ts for System Settings). The keys beside `path`, `mode` and
 * `photos`:
 *
 *   kind            "picture" (the default, and what a file from before video wallpapers means) or "video"
 *   video           an absolute path to a video file, played by the compositor (looped, muted); videos lists the
 *                   ones added
 *   style           "static" (default) or "live" for the bundled prints, remembered across selections
 *   pauseOnBattery  stop motion while on battery (on unless false)
 *
 * `path` stays the still wallpaper under a video: what Settings shows when the video goes. Older versions also wrote
 * `kind: "wallpaperengine"` and `workshop`, and Dashi's live shaders, `kind: "shader"`, `shader` and `fps` (retired
 * with Mochi, decisions.md D847): those read as a picture (RETIRED_KINDS, RETIRED_KEYS) and are never written. The former
 * print palette (`look`) is ignored in both Static and Live.
 */

import { isAbsolute } from "node:path";
import { isPhotoPath } from "../../shared/settings/index.ts";

export const PRINT_STYLES = ["static", "live"] as const;
export type PrintStyle = (typeof PRINT_STYLES)[number];
export const WALLPAPER_KINDS = ["picture", "video"] as const;
export type WallpaperKind = (typeof WALLPAPER_KINDS)[number];

/** Kinds older versions wrote that Dashi no longer runs: they read as a picture. */
export const RETIRED_KINDS: readonly string[] = ["wallpaperengine", "shader"];
/** Keys older versions wrote beside them: read past quietly, never written. */
export const RETIRED_KEYS: readonly string[] = ["workshop", "shader", "fps", "look"];

/** How many added videos the file keeps. */
export const MAX_VIDEOS = 24;

export const isWallpaperKind = (value: unknown): value is WallpaperKind => WALLPAPER_KINDS.some((kind) => kind === value);

const VIDEO_PATH = /^\/[^\0-\x1f\x7f]{1,4095}\.(?:mp4|m4v|webm|mkv|mov)$/i;
/** An absolute path to a video file the compositor can play. */
export const isVideoPath = (value: unknown): value is string => typeof value === "string" && VIDEO_PATH.test(value) && isAbsolute(value);
export const isVideoList = (value: unknown): value is string[] => Array.isArray(value) && value.length <= MAX_VIDEOS && value.every(isVideoPath);

/** The live keys of `appearance.wallpaper`, as the settings hold them. */
export interface LiveKeys {
  path?: string | undefined;
  style?: PrintStyle | undefined;
  kind?: WallpaperKind | undefined;
  video?: string | undefined;
  pauseOnBattery?: boolean | undefined;
}

/** What is running behind the windows: the one thing a choice comes to. */
export type LiveWallpaper = { kind: "picture" } | { kind: "print" } | { kind: "video"; video: string };

export interface LiveChoice {
  wallpaper: LiveWallpaper;
  pauseOnBattery: boolean;
}

/**
 * The choice the keys come to. A file from before video wallpapers has no `kind` and means a picture; a video whose
 * path is missing or invalid (or a retired kind) is a picture too, so the desktop never goes without a wallpaper.
 */
export function resolveLive(keys: LiveKeys): LiveChoice {
  const pauseOnBattery = keys.pauseOnBattery ?? true;
  if (keys.kind === "video" && keys.video !== undefined && isVideoPath(keys.video)) return { wallpaper: { kind: "video", video: keys.video }, pauseOnBattery };
  if (keys.style === "live" && !isPhotoPath(keys.path)) return { wallpaper: { kind: "print" }, pauseOnBattery };
  return { wallpaper: { kind: "picture" }, pauseOnBattery };
}
