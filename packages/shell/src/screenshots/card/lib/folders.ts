/**
 * The Save to menu's folders (card.tsx): Screenshots, Desktop, Documents and
 * Downloads, then up to three recent folders, each named for the menu; and
 * moving a capture into one, a name already there taking the next free one.
 */

import { basename, join, relative, sep } from "node:path";
import { moveInto, quietContext } from "../../../shared/files/index.ts";

export interface Folder {
  label: string;
  path: string;
}

/** Recent folders the menu keeps. */
export const MOST_RECENT = 3;

/** The four the menu always has, from the person's own folders (xdg user dirs), Screenshots first. */
export function standardFolders(screenshots: string, dirs: ReadonlyArray<{ name: string; path: string }>, home: string): Folder[] {
  const dir = (name: string, fallback: string): string => dirs.find((each) => each.name === name)?.path ?? join(home, fallback);
  return [
    { label: "Screenshots", path: screenshots },
    { label: "Desktop", path: dir("DESKTOP", "Desktop") },
    { label: "Documents", path: dir("DOCUMENTS", "Documents") },
    { label: "Downloads", path: dir("DOWNLOAD", "Downloads") },
  ];
}

/** `folder` first among the recent ones, at most `MOST_RECENT`, none of the standard four. */
export function withRecent(recent: readonly string[], folder: string, standard: readonly Folder[]): string[] {
  if (standard.some((each) => each.path === folder)) return recent.slice(0, MOST_RECENT);
  return [folder, ...recent.filter((each) => each !== folder)].slice(0, MOST_RECENT);
}

/** A folder's name in the menu: its own, with up to two folders above it when it is deep in home ("dashiOS › docs › assets"). */
export function folderLabel(path: string, home: string): string {
  const inside = relative(home, path);
  const parts = (inside.startsWith("..") || inside === "" ? path : inside).split(sep).filter(Boolean);
  return parts.length === 0 ? basename(path) || path : parts.slice(-3).join(" › ");
}

/** The menu's recent folders, as named there. */
export const recentFolders = (recent: readonly string[], home: string): Folder[] => recent.map((path) => ({ label: folderLabel(path, home), path }));

/** The line under the picture: where it is ("Saved in Desktop and copied"). */
export function savedLine(folder: string, standard: readonly Folder[], home: string, copied: boolean): string {
  const name = standard.find((each) => each.path === folder)?.label ?? folderLabel(folder, home);
  return copied ? `Saved in ${name} and copied` : `Saved in ${name}`;
}

/** Move the capture at `path` into `folder`; the path it has now (the same when it is already there). */
export async function moveShot(path: string, folder: string): Promise<string> {
  const moved = await moveInto(path, folder, quietContext());
  return moved ?? path;
}
