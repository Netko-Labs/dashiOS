/**
 * Short sounds the desktop plays (a notification's, hands-free dictation ending): a file from the freedesktop sound
 * theme, or one an app names, played by the session's own helper, `pw-play` (PipeWire's, which the session has;
 * spin/rpm/dashi.spec). Nothing plays without it or without the file. Never waited for.
 */

import { existsSync } from "node:fs";
import { join } from "node:path";

/** Where the freedesktop theme's sounds are. */
const THEME_DIRS = ["/usr/share/sounds/freedesktop/stereo"] as const;
const EXTENSIONS = [".oga", ".ogg", ".wav"] as const;

/** A notification's sound when its app names none. */
export const MESSAGE_SOUND = "message-new-instant";

/** The theme's file for a sound name (`message`, `bell`), or null. */
export function themeSound(name: string, exists: (path: string) => boolean = existsSync): string | null {
  if (!/^[a-z0-9-]{1,64}$/.test(name)) return null;
  for (const dir of THEME_DIRS) {
    for (const extension of EXTENSIONS) {
      const path = join(dir, `${name}${extension}`);
      if (exists(path)) return path;
    }
  }
  return null;
}

/** The file a notification plays: its own file, its named sound, else the theme's message sound. */
export function soundFor(asked: { file?: string; name?: string } | undefined, exists: (path: string) => boolean = existsSync): string | null {
  if (asked?.file?.startsWith("/") && exists(asked.file)) return asked.file;
  return (asked?.name ? themeSound(asked.name, exists) : null) ?? themeSound(MESSAGE_SOUND, exists) ?? themeSound("message", exists);
}

/** Plays a sound file with the session's helper; does nothing without one. */
export function playSound(path: string | null): void {
  const play = Bun.which("pw-play");
  if (!play || !path || !existsSync(path)) return;
  try {
    Bun.spawn([play, path], { stdout: "ignore", stderr: "ignore" });
  } catch {}
}
