/**
 * What dashi-comp draws round and dark (IPC `chrome {dark?, radius?,
 * reduceMotion?, row?, resize?}`): the title bars follow Dark Mode, every window's corners
 * follow the Appearance setting, and so do the window animations (Reduce
 * motion); a unified window's lights sit on the center line of its toolbar,
 * which grows with Text size (`row`, @dashi/ui's `toolbarHeight`, D1165); and
 * a window is resized by its edges, except on a TV (`resize`, D1726).
 * Each is sent when it first becomes known and again only
 * when it changes, so a settings file that is rewritten with the same
 * contents costs the compositor nothing.
 */

import type { Compositor } from "../compositor/index.ts";
import { CORNER_RADIUS, type CornerName } from "../shared/appearance/index.ts";

export class ChromeStyle {
  private dark: boolean | null = null;
  private radius: number | null = null;
  private reduceMotion: boolean | null = null;
  private row: number | null = null;
  private resize: boolean | null = null;

  constructor(private readonly compositor: Pick<Compositor, "chrome">) {}

  setDark(dark: boolean): void {
    if (dark === this.dark) return;
    this.dark = dark;
    this.send({ dark }, "title bars keep their colors");
  }

  setCorners(corners: CornerName): void {
    const radius = CORNER_RADIUS[corners];
    if (radius === this.radius) return;
    this.radius = radius;
    this.send({ radius }, "windows keep their corners");
  }

  setReduceMotion(reduceMotion: boolean): void {
    if (reduceMotion === this.reduceMotion) return;
    this.reduceMotion = reduceMotion;
    this.send({ reduceMotion }, "windows keep their animations");
  }

  /** A unified window's toolbar is `row` high: its lights go to the middle of it. */
  setRow(row: number): void {
    if (row === this.row) return;
    this.row = row;
    this.send({ row }, "windows' lights stay where the toolbar's middle was");
  }

  /** Whether a window is resized by its edges: not on a TV, where a press at the screen's edge is the app's. */
  setResize(resize: boolean): void {
    if (resize === this.resize) return;
    this.resize = resize;
    this.send({ resize }, "windows keep their resize border");
  }

  private send(params: { dark: boolean } | { radius: number } | { reduceMotion: boolean } | { row: number } | { resize: boolean }, consequence: string): void {
    this.compositor.chrome(params).catch((error) => console.error(`dashi-shell: ${consequence}:`, error));
  }
}
