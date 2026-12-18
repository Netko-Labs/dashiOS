/**
 * Library's films (docs/tv/design.md, "Apps"; decisions.md D1722), which the TV's voice plays by name too: every film
 * in the Videos folder and in the folders under it, read from the disk as it is. Nothing is copied or indexed: a film put there is in Library the next time
 * it is looked at. Bounded, so a deep or huge tree is read in part and not for ever; hidden folders and links are
 * passed by.
 */

import type { FileItem } from "../files/index.ts";

/** How far under Videos a film may be (Videos/Series/Season 1), and how many folders are read looking. */
export const FILM_DEPTH = 3;
export const FILM_FOLDERS = 400;

export interface Film {
  path: string;
  /** Its file's name without what follows the last dot. */
  name: string;
  /** The folder it is in, by name; empty for one in Videos itself. */
  folder: string;
  mtime: number;
  size: number;
}

export type ReadItems = (folder: string) => Promise<readonly FileItem[]>;

/** A film, by the type its name says: every `video/…`, the ones nothing here can play too (they say so when chosen). */
export const isFilm = (item: Pick<FileItem, "kind" | "mime" | "hidden">): boolean => item.kind === "file" && !item.hidden && item.mime.startsWith("video/");

const bare = (name: string): string => {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) : name;
};

export const filmOf = (item: FileItem, folder: string): Film => ({ path: item.path, name: bare(item.name), folder, mtime: item.mtime, size: item.size });

const byName = (a: { name: string }, b: { name: string }): number => a.name.localeCompare(b.name, undefined, { numeric: true });

/** The films under `root`, by name. */
export async function findFilms(root: string, read: ReadItems): Promise<Film[]> {
  const films: Film[] = [];
  let level: Array<{ path: string; name: string }> = [{ path: root, name: "" }];
  let seen = 0;
  for (let depth = 0; depth <= FILM_DEPTH && level.length > 0; depth += 1) {
    const next: typeof level = [];
    for (const folder of level) {
      if (seen >= FILM_FOLDERS) break;
      seen += 1;
      const items = await read(folder.path).catch((): readonly FileItem[] => []);
      for (const item of items) {
        if (isFilm(item)) films.push(filmOf(item, folder.name));
        else if (item.kind === "folder" && !item.hidden && !item.isLink) next.push({ path: item.path, name: item.name });
      }
    }
    level = next.sort(byName);
  }
  return films.sort(byName);
}
