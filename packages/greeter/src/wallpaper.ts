/**
 * The login screen's wallpaper (decisions.md D849): Dashi's default, Tidepool, from
 * the shell's folder beside this one (packages/shell/wallpapers/; installed, /usr/share/dashi/shell/,
 * which dashi-greeter requires). dashi-comp draws nothing behind the windows until it is asked (D847), so the
 * greeter asks for it with its first requests. On a TV the print moves (D1715): its loop is asked for after the
 * picture, which stays where the loop won't play.
 */

import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const LOGIN_WALLPAPER: string = fileURLToPath(new URL("../../shell/wallpapers/tidepool.webp", import.meta.url));

/** IPC `wallpaper` for the login screen, or null where the picture isn't there (true black then). */
export function loginWallpaper(path: string = LOGIN_WALLPAPER, exists: (path: string) => boolean = existsSync): { path: string; mode: "fill" } | null {
  return exists(path) ? { path, mode: "fill" } : null;
}

export const LOGIN_LOOP: string = fileURLToPath(new URL("../../shell/wallpapers/tidepool.webm", import.meta.url));

/** IPC `wallpaper` for a TV's login screen, after the picture: Tidepool's loop, or null off a TV and where it isn't there. */
export function loginLoop(tv: boolean, path: string = LOGIN_LOOP, exists: (path: string) => boolean = existsSync): { video: string; mode: "fill" } | null {
  return tv && exists(path) ? { video: path, mode: "fill" } : null;
}
