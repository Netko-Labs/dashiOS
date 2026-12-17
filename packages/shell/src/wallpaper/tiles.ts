/**
 * What System Settings' Wallpaper pane lists (design.html WP-3) and what choosing each writes: pure functions over
 * the settings, so the pane only draws. "Dashi's wallpapers" are the seven Yuzu prints, each a tile half Light and half
 * Dark; after them the photos and videos the person added, newest first, that are still there.
 */

import { statSync } from "node:fs";
import { basename, extname } from "node:path";
import { MAX_PHOTOS } from "../settings-app/sections.ts";
import { isPhotoPath } from "../shared/settings/index.ts";
import {
  BUNDLED,
  bundledPath,
  DEFAULT_WALLPAPER,
  lookFor,
  loopPath,
  selectedRef,
  stillPath,
  tilePath,
  WALLPAPER_DIR,
  type WallpaperChoice,
} from "./catalog.ts";
import { isVideoPath, MAX_VIDEOS, resolveLive } from "./live/choice.ts";

export interface WallpaperTile {
  /** Unique in the grid: Dashi's by name ("tidepool"), a photo by its path, a video as `video:` and its path. */
  ref: string;
  title: string;
  /** The line under its name: "Default", "Light and Dark", "Photo", "Video". */
  note: string;
  /** The picture the tile shows; null draws a play mark (a video has no picture of its own yet). */
  image: string | null;
}

const VIDEO = "video:";

/** Dashi's wallpapers, then the photos, then the videos the person added (newest first) that are still there. */
export function wallpaperTiles(photos: readonly string[], videos: readonly string[] = [], exists: (path: string) => boolean = isFile): WallpaperTile[] {
  const bundled = BUNDLED.map((entry): WallpaperTile => ({ ref: entry.id, title: entry.title, note: entry.note, image: tilePath(entry.id) }));
  const added = photos.filter(exists).map((path): WallpaperTile => ({ ref: path, title: named(path), note: "Photo", image: path }));
  const clips = videos.filter(exists).map((path): WallpaperTile => ({ ref: `${VIDEO}${path}`, title: named(path), note: "Video", image: null }));
  return [...bundled, ...added, ...clips];
}

/** The tile the settings have chosen: the video playing, or the picture (retired names resolve to Tidepool). */
export function chosenTile(choice: WallpaperChoice): string {
  const live = resolveLive(choice);
  return live.wallpaper.kind === "video" ? `${VIDEO}${live.wallpaper.video}` : selectedRef(choice);
}

/** What choosing `ref` writes to `appearance.wallpaper`: the default is the absence of a path. */
export function patchFor(ref: string): { kind: "picture"; path: string | undefined } | { kind: "video"; video: string } {
  if (ref.startsWith(VIDEO)) return { kind: "video", video: ref.slice(VIDEO.length) };
  return { kind: "picture", path: ref === DEFAULT_WALLPAPER ? undefined : ref };
}

/** The wallpaper in use, as Settings' hero shows it (WP-3): a picture of it in the look showing now, its name, what it does, and its file. */
export interface InUse {
  image: string | null;
  title: string;
  line: string;
  file: string;
}

const named = (path: string): string => basename(path, extname(path));

export function inUse(choice: WallpaperChoice, dark: boolean, dir: string = WALLPAPER_DIR): InUse {
  const live = resolveLive(choice);
  if (live.wallpaper.kind === "video") {
    const { video } = live.wallpaper;
    return { image: null, title: named(video), line: "Your video · it plays muted, and stands still while nobody sees it", file: video };
  }
  const ref = selectedRef(choice);
  const follows = choice.follow !== false;
  if (isPhotoPath(ref))
    return { image: ref, title: named(ref), line: follows ? "Your photo · a fifth darker by night" : "Your photo · as it is, by day and by night", file: ref };
  const look = lookFor(choice, dark);
  const title = BUNDLED.find((entry) => entry.id === ref)?.title ?? ref;
  const line = follows
    ? "Dashi’s own · its Light and Dark looks follow Appearance"
    : `Dashi’s own · its ${look === "dark" ? "Dark" : "Light"} look, by day and by night`;
  const summary = live.wallpaper.kind === "print" ? `Yuzu Live · ${look === "dark" ? "Dark" : "Light"}` : line;
  return {
    image: stillPath(ref, look, dir),
    title,
    line: summary,
    file: live.wallpaper.kind === "print" ? loopPath(ref, look, dir) : bundledPath(ref, look, dir),
  };
}

/** `photos` with `path` first, once, and no more than the file keeps. */
export function withPhoto(photos: readonly string[], path: string): string[] {
  return [path, ...photos.filter((photo) => photo !== path)].slice(0, MAX_PHOTOS);
}

/** `videos` with `path` first, once, and no more than the file keeps. */
export const withVideo = (videos: readonly string[], path: string): string[] => [path, ...videos.filter((video) => video !== path)].slice(0, MAX_VIDEOS);

const isFile = (path: string): boolean => {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
};

const PHOTOS = new Set([".png", ".jpg", ".jpeg", ".webp"]);

/**
 * What adding `typed` (the path the file chooser gave) writes, or why it can't be a wallpaper: a photo (PNG, JPEG,
 * WebP) or a video (MP4, WebM, MKV, MOV), added first to its list and chosen.
 */
export function addedFile(
  typed: string,
  choice: { photos?: readonly string[] | undefined; videos?: readonly string[] | undefined },
  exists: (path: string) => boolean = isFile,
): { problem: string } | { patch: { photos: string[]; path: string; kind: "picture" } | { videos: string[]; video: string; kind: "video" } } {
  const path = typed.trim();
  if (!isPhotoPath(path) && !isVideoPath(path)) return { problem: "Only photos (PNG, JPEG, WebP) and videos (MP4, WebM, MKV, MOV) can be wallpapers." };
  if (!exists(path)) return { problem: "There is no such file." };
  if (isVideoPath(path)) return { patch: { videos: withVideo(choice.videos ?? [], path), video: path, kind: "video" } };
  if (!PHOTOS.has(extname(path).toLowerCase())) return { problem: "Only photos (PNG, JPEG, WebP) and videos (MP4, WebM, MKV, MOV) can be wallpapers." };
  return { patch: { photos: withPhoto(choice.photos ?? [], path), path, kind: "picture" } };
}
