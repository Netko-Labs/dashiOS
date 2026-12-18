/**
 * ⇧❖3 and ⇧❖4 (keymap.ts): a PNG of the screen, an area of it, or a window,
 * saved to ~/Pictures/Screenshots (or the folder chosen with "Make
 * Screenshots Go Here") with the name macOS gives it. dashi-comp encodes and
 * writes the file (comp/src/capture.rs), from the live screen or from a hold
 * (`frozen`); this module picks the name, asks, and tells who listens (the
 * capture card, card/) of each capture a person took. An agent's captures
 * never come here.
 */

import { existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Compositor } from "../compositor/index.ts";
import { heldNow, holdScreen, letGo } from "./lib/held.ts";
import { readPrefs } from "./lib/prefs.ts";

/** A capture a person took: its file and its size in pixels. */
export interface Taken {
  path: string;
  width: number;
  height: number;
}

const listeners = new Set<(taken: Taken) => void>();

/** Hear of each capture a person takes (the capture card); returns the stop. */
export function onScreenshot(listener: (taken: Taken) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Paths of captures still being written: a second press in the same second must not reuse one. */
const inFlight = new Set<string>();

/** ~/Pictures/Screenshots. HOME is read on each use (os.homedir() caches it), so a test can point it elsewhere. */
export function defaultScreenshotDirectory(): string {
  return join(process.env.HOME || homedir(), "Pictures", "Screenshots");
}

/** Where screenshots go: the folder chosen in the card ("Make Screenshots Go Here"), else ~/Pictures/Screenshots. */
export function screenshotDirectory(): string {
  return readPrefs().folder ?? defaultScreenshotDirectory();
}

const pad = (value: number): string => String(value).padStart(2, "0");

/**
 * The file name for a capture taken at `when`, in local time (no colons, since
 * some file systems and tools reject them): "Screenshot 2026-10-30 at
 * 01.23.45.png". A second capture in the same second gets " (2)", " (3)", …
 * `taken` says which names are already in use.
 */
export function screenshotName(when: Date, taken: (name: string) => boolean): string {
  const day = `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}`;
  const time = `${pad(when.getHours())}.${pad(when.getMinutes())}.${pad(when.getSeconds())}`;
  const stem = `Screenshot ${day} at ${time}`;
  const named = (copy: number): string => `${copy === 1 ? stem : `${stem} (${copy})`}.png`;
  let copy = 1;
  while (taken(named(copy))) copy += 1;
  return named(copy);
}

/**
 * Save a PNG of the screen (`output`, else the one under the pointer), of
 * `rect` on it (global logical pixels), or of `window` (the compositor's
 * window number); from the hold `frozen` when given (a held window `shadow`
 * or not). Resolves with the path once dashi-comp has written it; rejects
 * with its error (for example, a window with no surface).
 */
export async function takeScreenshot(
  compositor: Pick<Compositor, "capture">,
  options: { window?: number; rect?: { x: number; y: number; width: number; height: number }; output?: string; frozen?: number; shadow?: boolean } = {},
): Promise<string> {
  let dir = screenshotDirectory();
  try {
    mkdirSync(dir, { recursive: true });
  } catch {
    // The folder chosen is gone (a drive unplugged): the default, as ever.
    dir = defaultScreenshotDirectory();
    mkdirSync(dir, { recursive: true });
  }
  // Picking the name and reserving it happen with no await between them.
  const taken = (name: string): boolean => {
    const file = join(dir, name);
    return inFlight.has(file) || existsSync(file);
  };
  const path = join(dir, screenshotName(new Date(), taken));
  inFlight.add(path);
  let size = { width: 0, height: 0 };
  try {
    const captured = await compositor.capture({
      path,
      ...(options.window === undefined ? {} : { window: options.window }),
      ...(options.rect === undefined ? {} : { rect: options.rect }),
      ...(options.output === undefined ? {} : { output: options.output }),
      ...(options.frozen === undefined ? {} : { frozen: options.frozen }),
      ...(options.shadow === undefined ? {} : { shadow: options.shadow }),
    });
    size = { width: captured.width, height: captured.height };
  } finally {
    inFlight.delete(path);
  }
  console.log(`dashi-shell: screenshot saved to ${path}`);
  for (const listener of listeners) listener({ path, ...size });
  return path;
}

/**
 * ⇧❖3: every screen, a picture each, the order given (the main display's
 * first), all from one hold so they are of the same moment and the capture
 * card is in none of them. During ⇧❖4's selection, from its hold (a new one
 * would end it); live when the screen can't be held.
 */
export async function takeScreens(compositor: Pick<Compositor, "capture" | "freeze" | "thaw">, outputs: ReadonlyArray<string | undefined>): Promise<string[]> {
  const already = heldNow();
  const own = already ? null : await holdScreen(compositor);
  const hold = already ?? own;
  try {
    const paths: string[] = [];
    for (const output of outputs) {
      paths.push(
        await takeScreenshot(compositor, {
          ...(output === undefined ? {} : { output }),
          ...(hold && output !== undefined ? { frozen: hold.id } : {}),
        }),
      );
    }
    return paths;
  } finally {
    letGo(compositor, own);
  }
}
