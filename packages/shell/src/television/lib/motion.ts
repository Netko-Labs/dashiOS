/**
 * When a TV's wallpaper moves (docs/tv/design.md, "The wallpaper"; decisions.md D1715): while one of Dashi's own screens
 * shows it (the home, the lock, a prompt) and the screen is lit. Under an app, or with the screen off, it stands still
 * and nothing is decoded (IPC `wallpaper {paused}`).
 */

import type { PrintStyle, WallpaperSync } from "../../wallpaper/index.ts";

/** What a print does on a TV until the person says: it moves. A desktop's stands still (D1666). */
export const TV_PRINT_STYLE: PrintStyle = "live";

export class TvMotion {
  private covered = false;
  private dark = false;

  constructor(private readonly sync: Pick<WallpaperSync, "pause">) {}

  /** An app is in front, or one of Dashi's own screens is. */
  cover(covered: boolean): void {
    this.covered = covered;
    this.say();
  }

  /** The screen went dark, or came back. */
  darken(dark: boolean): void {
    this.dark = dark;
    this.say();
  }

  private say(): void {
    this.sync.pause(this.covered || this.dark);
  }
}
