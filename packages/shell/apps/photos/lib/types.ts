/** What Photos on a TV is given, what it shows, and how it starts (model.ts). */

import type { FileItem } from "../../../src/shared/files/index.ts";
import type { Album } from "./albums.ts";
import type { Shown } from "./shown.ts";

export interface PhotosNeeds {
  /** The albums as the disk has them now. */
  albums: () => Promise<Album[]>;
  /** A folder's pictures, in an album's order. */
  pictures: (folder: string) => Promise<FileItem[]>;
  shown: Shown;
  /** Keeps the screen on, while a slideshow plays. */
  awake: (on: boolean) => void;
  /** Back from the albums: out of Photos, which keeps running. From a picture opened by itself: Photos is done. */
  leave: () => void;
}

export interface PhotosView {
  scene: "albums" | "album" | "picture";
  albums: readonly Album[];
  /** The album that is open, or the folder of a picture opened by itself. */
  album: Pick<Album, "path" | "name"> | null;
  items: readonly FileItem[];
  /** The tile with the ring; in a picture, the one that shows. */
  at: number;
  /** Still being read from the disk. */
  reading: boolean;
  /** The file the picture is drawn from, and the next one's; null while it is made, or when it can't be. */
  source: string | null;
  ahead: string | null;
  /** The picture that shows can't be drawn. */
  cannot: boolean;
  lineShown: boolean;
  playing: boolean;
}

/** One picture opened by itself (from Files): it shows at once, among its folder's pictures. */
export interface PhotosStart {
  folder: string;
  name: string;
  path: string;
}
