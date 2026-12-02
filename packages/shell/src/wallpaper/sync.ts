/**
 * Keeps the compositor's wallpaper where settings.json, Dark Mode and the lock say: Dashi's own in the look
 * Appearance is in, a photo a fifth darker by night (catalog.ts), and while the session is locked with Show on the
 * lock screen off, Dashi's default (WP-3). Sent when it first becomes known and again only when the request
 * changes, so a settings file rewritten with the same contents costs the compositor nothing (and a photo is not
 * decoded twice). A load that fails after the compositor accepted the request comes back as a `wallpaper` event; the
 * wallpaper that was there stays.
 */

import type { Compositor } from "../compositor/index.ts";
import { lockChoice, type WallpaperChoice, wallpaperRequest } from "./catalog.ts";

export class WallpaperSync {
  private sent: string | null = null;
  private paused: boolean | null = null;
  private choice: WallpaperChoice | null = null;
  private dark = false;
  private locked = false;

  constructor(private readonly compositor: Pick<Compositor, "wallpaper">) {}

  /**
   * Stop or resume a video wallpaper (IPC `wallpaper {paused}`; a paused one schedules no frames). Sent when it
   * changes.
   */
  pause(paused: boolean): void {
    if (paused === this.paused) return;
    this.paused = paused;
    this.compositor.wallpaper({ paused }).catch((error) => {
      this.paused = null;
      console.error("dashi-shell: could not pause the wallpaper:", error instanceof Error ? error.message : error);
    });
  }

  /** The choice the settings now hold. */
  apply(choice: WallpaperChoice): void {
    this.choice = choice;
    this.send();
  }

  /** Dark Mode turned on or off: Dashi's own wallpapers change look, a photo dims or comes back. */
  setDark(dark: boolean): void {
    if (dark === this.dark) return;
    this.dark = dark;
    this.send();
  }

  /** The session locked or unlocked. */
  setLocked(locked: boolean): void {
    if (locked === this.locked) return;
    this.locked = locked;
    this.send();
  }

  private send(): void {
    if (this.choice === null) return;
    const request = wallpaperRequest(this.locked ? lockChoice(this.choice) : this.choice, this.dark);
    const key = JSON.stringify(request);
    if (key === this.sent) return;
    this.sent = key;
    this.compositor.wallpaper(request).catch((error) => {
      // Not remembered as sent: the next change tries again.
      this.sent = null;
      console.error("dashi-shell: the wallpaper stays as it was:", error instanceof Error ? error.message : error);
    });
  }
}

/** Logs a wallpaper that could not be loaded, for whoever reads the session log. */
export function reportWallpaper(event: { ok: boolean; path: string | null; error?: string }): void {
  if (!event.ok)
    console.error(`dashi-shell: the wallpaper ${event.path ?? ""} did not load (${event.error ?? "unknown reason"}); the wallpaper stays as it was`);
}
