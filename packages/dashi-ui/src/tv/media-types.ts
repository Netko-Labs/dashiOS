/** What an app's pictures and films are given (pictures.tsx, picture.tsx, film.tsx): a grid of pictures, one picture, a film. */

import type { ReactNode } from "react";
import type { TvKey } from "./lib/types.ts";

/** A tile a picture fills (an album's cover, a photo): its name, read out and drawn under it in a named grid with `note` ("12 photos"). */
export interface TvPictureTile {
  id: string;
  name: string;
  note?: string;
  /** What fills the tile, `width` by `height` points with corners of `radius`: a picture cropped to it, or what stands for one. */
  picture: (size: { width: number; height: number; radius: number }) => ReactNode;
  /** How far through it one got, 0 to 1 (a film begun): a bar along the tile's foot. None without it. */
  progress?: number;
}

export interface TvPicturesProps {
  tiles: readonly TvPictureTile[];
  /** Each tile's name and note under it, two rows showing; without, the pictures alone, three rows. */
  named?: boolean;
  /** The one with the ring; null while the ring is elsewhere. */
  at: number | null;
  onPress: (index: number) => void;
}

/** One picture on the whole screen. */
export interface TvPictureProps {
  /** The picture's file, one Metal draws as it is; null while there is none to draw yet. `ahead`: the one after it, drawn unseen. */
  source: string | null;
  ahead?: string | null;
  /** At the picture's foot while `lineShown`: its name, a line about it, what the buttons do, where it is among the rest. */
  line: { name: string; about: string; hint: string; count: string };
  lineShown: boolean;
  /** In the picture's place: why there is none to see. */
  note?: string | null;
  onKey: (key: TvKey) => void;
}

/** A row of the list over a film: a subtitle or sound track, or something to do. */
export interface TvFilmRow {
  id: string;
  name: string;
  /** Over the row: what the rows from here on are ("Subtitles"). */
  heading?: string;
  /** It is the one in use: a mark before its name. */
  chosen?: boolean;
}

export interface TvFilmMenu {
  rows: readonly TvFilmRow[];
  /** The row with the ring. */
  at: number;
}

/** A film on the whole screen. */
export interface TvFilmProps {
  /** The socket the film's frames come on (an `Embed`'s, docs/play.md); null while there are none to show. */
  socket: string | null;
  /**
   * At the film's foot while `lineShown`: its name, how it stands ("Paused"), what the buttons do, its times
   * ("12:04 · −1:18:22"), and how far through it is, 0 to 1 (null while nobody knows; no bar without it).
   */
  line: { name: string; about: string; hint: string; times: string; progress?: number | null };
  lineShown: boolean;
  /** Over the film's right: what to choose from. */
  menu?: TvFilmMenu | null;
  /** In the film's place: why there is none to see, with what the buttons do (`line.hint`) under it. */
  note?: string | null;
  onKey: (key: TvKey) => void;
}
