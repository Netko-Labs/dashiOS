/** The seven Yuzu prints, personal pictures and videos, and their compositor requests (design.html WP-1). */

import { join } from "node:path";
import { isPhotoPath } from "../shared/settings/index.ts";
import { type LiveKeys, resolveLive } from "./live/choice.ts";

export const WALLPAPER_MODES = ["fill", "fit", "center"] as const;
export type WallpaperMode = (typeof WALLPAPER_MODES)[number];
export const DEFAULT_WALLPAPER_MODE: WallpaperMode = "fill";

export const isWallpaperMode = (value: unknown): value is WallpaperMode => WALLPAPER_MODES.some((mode) => mode === value);

/** A wallpaper's two looks. */
export const LOOKS = ["light", "dark"] as const;
export type Look = (typeof LOOKS)[number];
export const isLook = (value: unknown): value is Look => LOOKS.some((look) => look === value);

export interface Bundled {
  id: string;
  title: string;
  /** The line under its tile in Settings (WP-3). */
  note: string;
}

/** In the order System Settings shows them; the first is the default. */
export const BUNDLED = [
  { id: "tidepool", title: "Tidepool", note: "Default" },
  { id: "cloud-ferry", title: "Cloud Ferry", note: "Light and Dark" },
  { id: "orchard", title: "Orchard", note: "Light and Dark" },
  { id: "starfisher", title: "Starfisher", note: "Light and Dark" },
  { id: "maple-current", title: "Maple Current", note: "Light and Dark" },
  { id: "firefly-station", title: "Firefly Station", note: "Light and Dark" },
  { id: "saffron-bath", title: "Saffron Bath", note: "Light and Dark" },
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
/** A look of a wallpaper Dashi ships, as the compositor shows it. */
export const bundledPath = (id: string, look: Look, dir: string = WALLPAPER_DIR): string => join(dir, `${id}-${look}.webp`);
/** A silent loop rendered from the same Blender scene as the still. */
export const loopPath = (id: string, look: Look, dir: string = WALLPAPER_DIR): string => join(dir, `${id}-${look}.webm`);
/** A look's still (400 × 250): Settings' hero and the Displays pane. */
export const stillPath = (id: string, look: Look, dir: string = WALLPAPER_DIR): string => join(dir, `${id}-${look}.still.webp`);
/** Its tile in Settings: the Light look left, the Dark look right. */
export const tilePath = (id: string, dir: string = WALLPAPER_DIR): string => join(dir, `${id}.tile.webp`);

/** The choice as the settings hold it: nothing set is the default wallpaper, following Light and Dark. */
export interface WallpaperChoice extends LiveKeys {
  mode: WallpaperMode;
  /** Follow Light and Dark (WP-3): on unless false. */
  follow?: boolean | undefined;
  /** The look kept while Follow Light and Dark is off; Light unless set. */
  look?: Look | undefined;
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

/** The look Dashi's wallpaper shows: Appearance's while it follows Light and Dark, else the one kept. */
export const lookFor = (choice: Pick<WallpaperChoice, "follow" | "look">, dark: boolean): Look =>
  choice.follow === false ? (choice.look ?? "light") : dark ? "dark" : "light";

/** How much light a photo loses by night while it follows Light and Dark (WP-1: a fifth). */
export const PHOTO_NIGHT_DIM = 0.2;

/** IPC `wallpaper`: a picture (a photo dimmed by night), or a video the compositor plays. */
export type WallpaperRequest = { path: string; mode: WallpaperMode; dim?: number } | { video: string; mode: WallpaperMode };

/**
 * The compositor's `wallpaper` request for `choice` in Dark Mode or not: the video when one is chosen, else the
 * picture: one of Dashi's own in its look (always filling the screen: it is drawn for one), or a photo as the person
 * placed it, a fifth darker by night.
 */
export function wallpaperRequest(choice: WallpaperChoice, dark: boolean, dir: string = WALLPAPER_DIR): WallpaperRequest {
  const live = resolveLive(choice);
  if (live.wallpaper.kind === "video") return { video: live.wallpaper.video, mode: choice.mode };
  const ref = selectedRef(choice);
  if (isBundled(ref)) {
    const look = lookFor(choice, dark);
    if (live.wallpaper.kind === "print") return { video: loopPath(ref, look, dir), mode: "fill" };
    return { path: bundledPath(ref, look, dir), mode: "fill" };
  }
  return dark && choice.follow !== false ? { path: ref, mode: choice.mode, dim: PHOTO_NIGHT_DIM } : { path: ref, mode: choice.mode };
}

/**
 * What the lock shows (WP-3, Show on the lock screen): the wallpaper itself, or with the row off, Dashi's default in
 * the look the wallpaper follows (a person's photo stays off the lock).
 */
export function lockChoice(choice: WallpaperChoice): WallpaperChoice {
  return choice.lockScreen === false ? { mode: DEFAULT_WALLPAPER_MODE, follow: choice.follow, look: choice.look } : choice;
}

/** What a small picture of the wallpaper is read from: a picture (a still of Dashi's look, a photo), or a video's first frame. */
export type WallpaperStill = { image: string } | { video: string };

/** What a picture of `choice` in a mode is read from (the lock's clock colour, Settings' lock preview): the video itself, else `wallpaperStill`'s picture. */
export function wallpaperSource(choice: WallpaperChoice, dark: boolean, dir: string = WALLPAPER_DIR): WallpaperStill {
  const live = resolveLive(choice);
  if (live.wallpaper.kind === "video") return { video: live.wallpaper.video };
  const ref = selectedRef(choice);
  return { image: isPhotoPath(ref) ? ref : stillPath(ref, lookFor(choice, dark), dir) };
}

/** The still of what is behind the windows now, for a picture of it (Settings' hero, Displays): a still of Dashi's look, a photo itself, or none for a video. */
export function wallpaperStill(choice: WallpaperChoice, dark: boolean, dir: string = WALLPAPER_DIR): string | null {
  const source = wallpaperSource(choice, dark, dir);
  return "image" in source ? source.image : null;
}
