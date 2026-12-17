/**
 * The login screen's wallpaper (decisions.md D849): Dashi's default, Tidepool, in its Dark look (nobody has chosen a
 * mode yet), from the shell's folder beside this one (packages/shell/wallpapers/; installed, /usr/share/dashi/shell/,
 * which dashi-greeter requires). dashi-comp draws nothing behind the windows until it is asked (D847), so the
 * greeter asks for it with its first requests.
 */

import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const LOGIN_WALLPAPER: string = fileURLToPath(new URL("../../shell/wallpapers/tidepool-dark.webp", import.meta.url));

/** IPC `wallpaper` for the login screen, or null where the picture isn't there (true black then). */
export function loginWallpaper(path: string = LOGIN_WALLPAPER, exists: (path: string) => boolean = existsSync): { path: string; mode: "fill" } | null {
  return exists(path) ? { path, mode: "fill" } : null;
}
