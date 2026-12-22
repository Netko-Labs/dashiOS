/**
 * A small still of the wallpaper, as the screen shows it, for the clock's colour (LK-2, decisions.md D987):
 * `CLOCK_COLOUR.still.width` wide and as tall as the screen's shape says, cropped as the wallpaper fills the
 * screen, packed RGB. ImageMagick reads a picture (the dashi package requires it; a box filter, as the
 * reference set's walls20.py averages), FFmpeg a video's first frame; anything else, or a failure, gives
 * null and the clock takes mauve's hue. Read once per wallpaper, mode and screen size (lock/lib/colours.ts).
 */

import { LOCK_SCREEN } from "@dashios/ui";
import type { WallpaperStill } from "../../wallpaper/index.ts";

/** Packed RGB of `source` at `width` × `height`, or null. */
export type ReadStill = (source: WallpaperStill, width: number, height: number) => Promise<Uint8Array | null>;

/** The still's size for a screen `width` × `height`: as wide as the recipe says, as tall as the screen's shape. */
export function stillSize(width: number, height: number): { width: number; height: number } {
  const across = LOCK_SCREEN.clockColour.still.width;
  return { width: across, height: Math.max(1, Math.round((across * height) / Math.max(1, width))) };
}

/** The command that prints the still's bytes: ImageMagick for a picture, FFmpeg's first frame for a video. */
export function stillCommand(source: WallpaperStill, width: number, height: number): string[] {
  const size = `${width}x${height}`;
  if ("image" in source)
    return ["magick", `${source.image}[0]`, "-filter", "Box", "-resize", `${size}^`, "-gravity", "center", "-extent", size, "-depth", "8", "rgb:-"];
  const fill = `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`;
  return ["ffmpeg", "-v", "error", "-i", source.video, "-frames:v", "1", "-vf", fill, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"];
}

/** How long a still may take to read before the clock keeps mauve. */
const READ_MS = 5000;

/** The session's reader: the command's bytes when it printed a whole still, else null. */
export const readStill: ReadStill = async (source, width, height) => {
  const command = stillCommand(source, width, height);
  if (!Bun.which(command[0] ?? "")) return null;
  try {
    const child = Bun.spawn(command, { stdin: "ignore", stdout: "pipe", stderr: "ignore", timeout: READ_MS });
    const [bytes, code] = await Promise.all([new Response(child.stdout).arrayBuffer(), child.exited]);
    const rgb = new Uint8Array(bytes);
    return code === 0 && rgb.length === width * height * 3 ? rgb : null;
  } catch {
    return null;
  }
};
