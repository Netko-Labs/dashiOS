/**
 * Photos' albums (docs/tv/design.md, "Apps"; decisions.md D1720): the Pictures folder and each folder under it that
 * holds pictures, read from the disk as it is. Nothing is copied, indexed or kept: an album is a folder, and a folder
 * of pictures put there is an album the next time the albums are read. Bounded, so a deep or huge tree is read in part
 * and not for ever; hidden folders and links are passed by.
 */

import type { FileItem } from "../../../src/shared/files/index.ts";

/** How far under Pictures an album may be (Pictures/2026/Holiday/Day 1), and how many folders are read looking. */
export const ALBUM_DEPTH = 3;
export const ALBUM_FOLDERS = 400;

export interface Album {
  /** The folder. */
  path: string;
  name: string;
  /** How many pictures are in it, the folders inside it aside. */
  count: number;
  /** Its newest picture. */
  cover: FileItem;
}

/** What a folder holds, or nothing when it can't be read. */
export type ReadItems = (folder: string) => Promise<readonly FileItem[]>;

/** A picture, by the type its name says: every `image/…`, the ones nothing here can draw too (they are named in the grid). */
export const isPicture = (item: Pick<FileItem, "kind" | "mime" | "hidden">): boolean => item.kind === "file" && !item.hidden && item.mime.startsWith("image/");

/** A folder's pictures as an album shows them: oldest first, as they were taken, names settling a tie. */
export function picturesOf(items: readonly FileItem[]): FileItem[] {
  return items.filter(isPicture).sort((a, b) => a.mtime - b.mtime || a.name.localeCompare(b.name, undefined, { numeric: true }));
}

/**
 * The albums under `root`: the folder itself first when it holds pictures, then the others, the one with the newest
 * picture first.
 */
export async function findAlbums(root: string, rootName: string, read: ReadItems): Promise<Album[]> {
  const albums: Album[] = [];
  let level: Array<{ path: string; name: string }> = [{ path: root, name: rootName }];
  let seen = 0;
  for (let depth = 0; depth <= ALBUM_DEPTH && level.length > 0; depth += 1) {
    const next: typeof level = [];
    for (const folder of level) {
      if (seen >= ALBUM_FOLDERS) break;
      seen += 1;
      const items = await read(folder.path);
      const pictures = picturesOf(items);
      const cover = pictures.at(-1);
      if (cover) albums.push({ path: folder.path, name: folder.name, count: pictures.length, cover });
      for (const item of items) if (item.kind === "folder" && !item.hidden && !item.isLink) next.push({ path: item.path, name: item.name });
    }
    level = next.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  }
  const [first, ...rest] = albums;
  if (!first) return [];
  const newestFirst = (list: Album[]): Album[] => list.sort((a, b) => b.cover.mtime - a.cover.mtime || a.name.localeCompare(b.name));
  return first.path === root ? [first, ...newestFirst(rest)] : newestFirst(albums);
}
