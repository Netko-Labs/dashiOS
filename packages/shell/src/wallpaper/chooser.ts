/**
 * "Add a photo…": the desktop's own file chooser through xdg-desktop-portal
 * (portal/file-chooser.ts), filtered to photos and videos for a wallpaper
 * (design.html WP-3), or to photos (an account's picture). Where there is no
 * session bus or no portal (a development run), `choose` rejects and System
 * Settings says how to get it back.
 */

import type { DBusConnection } from "../shared/dbus/index.ts";
import { chooseFile, pathFromUri as fileFromUri, pickedPath as pickedFile } from "../shared/portal/index.ts";
import { isPhotoPath } from "../shared/settings/index.ts";

/** Picks a photo (or a photo or a video for the wallpaper); null when the person cancelled. */
export interface PhotoChooser {
  choose(kind?: "photo" | "wallpaper"): Promise<string | null>;
}

const PHOTOS = ["image/png", "image/jpeg", "image/webp"] as const;
const VIDEOS = ["video/mp4", "video/webm", "video/x-matroska", "video/quicktime"] as const;

/** The portal's title and filter for each kind of file. */
const DIALOGS = {
  photo: { title: "Choose a Photo", filter: { name: "Images", types: PHOTOS } },
  wallpaper: { title: "Choose a Photo or a Video", filter: { name: "Photos and videos", types: [...PHOTOS, ...VIDEOS] } },
} as const;

/** The photo path a `file://` URI names (percent-decoded), or null for anything else. */
export const pathFromUri = (uri: unknown): string | null => fileFromUri(uri, isPhotoPath);

/** The first usable photo of a `Response`'s results, or null (cancelled, or nothing we can use). */
export const pickedPath = (code: unknown, results: unknown): string | null => pickedFile(code, results, isPhotoPath);

export function portalChooser(connect?: () => Promise<DBusConnection>): PhotoChooser {
  return {
    choose: (kind = "photo") => chooseFile({ ...DIALOGS[kind], accept: isPhotoPath }, connect),
  };
}
