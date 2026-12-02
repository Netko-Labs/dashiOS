/**
 * Taking the measure of another maker's icon (measure.ts, IC-8): its pixels at 64 × 64 from ImageMagick (which the
 * dashi package requires, as Preview does), the file given on standard input under the coder its name says (PNG, SVG,
 * XPM; nothing else is read), with Preview's resource limits; a run that takes too long is stopped. Never on the
 * shell's start: an icon is measured the first time it is drawn, off the frame.
 */

import { type IconShapeMeasure, MEASURE_SIDE, shapeOf } from "./measure.ts";

/** The coder for an icon file, by its name; null for one the measure doesn't read. */
export function coderOf(path: string): string | null {
  const extension = /\.([a-z]+)$/i.exec(path)?.[1]?.toLowerCase();
  if (extension === "png") return "png";
  if (extension === "svg" || extension === "svgz") return "svg";
  if (extension === "xpm") return "xpm";
  return null;
}

/** The `magick` arguments that print an icon's RGBA pixels at the measure's side, transparent round it. */
export function measureArgs(coder: string): string[] {
  const side = `${MEASURE_SIDE}x${MEASURE_SIDE}`;
  const limits = ["-limit", "memory", "256MiB", "-limit", "map", "512MiB", "-limit", "disk", "0", "-limit", "time", "10"];
  const density = coder === "svg" ? ["-density", "384"] : [];
  return [
    "magick",
    ...limits,
    "-background",
    "none",
    ...density,
    `${coder}:-[0]`,
    "-resize",
    side,
    "-gravity",
    "center",
    "-extent",
    side,
    "-depth",
    "8",
    "rgba:-",
  ];
}

/** How long a measure may take before it is stopped. */
const MEASURE_TIMEOUT_MS = 5000;

/** The pixels of `path`, or null (not a file it reads, ImageMagick missing or refusing). */
async function readPixels(path: string): Promise<Uint8Array | null> {
  const coder = coderOf(path);
  if (!coder || !path.startsWith("/")) return null;
  try {
    const proc = Bun.spawn(measureArgs(coder), { stdin: Bun.file(path), stdout: "pipe", stderr: "ignore" });
    const timer = setTimeout(() => proc.kill(), MEASURE_TIMEOUT_MS);
    const bytes = new Uint8Array(await new Response(proc.stdout).arrayBuffer());
    clearTimeout(timer);
    return (await proc.exited) === 0 ? bytes : null;
  } catch {
    return null;
  }
}

/** The measure of the icon at `path`, or null when it can't be taken. */
export async function measureIcon(path: string, read: (path: string) => Promise<Uint8Array | null> = readPixels): Promise<IconShapeMeasure | null> {
  const pixels = await read(path);
  return pixels && pixels.length === MEASURE_SIDE * MEASURE_SIDE * 4 ? shapeOf(pixels) : null;
}
