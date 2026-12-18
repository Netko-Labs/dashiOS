/**
 * A photo made the wallpaper, from outside System Settings: Preview's Set as
 * Wallpaper writes what Settings › Wallpaper's Add a photo writes (the photo
 * first in `appearance.wallpaper.photos`, chosen, a picture), and the shell's
 * watcher puts it on the desktop. Settings' own lists use `withPhoto` too.
 */

import { extname } from "node:path";
import { isPhotoPath } from "./file.ts";
import { ensure, updateSettingsFile } from "./write.ts";

/** How many photos Settings › Wallpaper keeps in its list. */
export const MAX_PHOTOS = 24;

/** The kinds a photo wallpaper can be. */
const PHOTO_KINDS = new Set([".png", ".jpg", ".jpeg", ".webp"]);

/** `photos` with `path` first, once, and no more than the file keeps. */
export function withPhoto(photos: readonly string[], path: string): string[] {
  return [path, ...photos.filter((photo) => photo !== path)].slice(0, MAX_PHOTOS);
}

/** Whether `path` can be a photo wallpaper: absolute, a PNG, JPEG or WebP. */
export const canBeWallpaper = (path: string): boolean => isPhotoPath(path) && PHOTO_KINDS.has(extname(path).toLowerCase());

/** Makes the photo at `path` the wallpaper in the settings file at `file`; throws when the file can't be written. */
export function setPhotoWallpaper(path: string, file: string): void {
  updateSettingsFile(file, (root) => {
    const wallpaper = ensure(root, ["appearance", "wallpaper"]);
    const photos = Array.isArray(wallpaper.photos) ? wallpaper.photos.filter((each): each is string => isPhotoPath(each)) : [];
    wallpaper.photos = withPhoto(photos, path);
    wallpaper.path = path;
    wallpaper.kind = "picture";
  });
}
