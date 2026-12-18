/** What Library on a TV is given, what it shows, and how it starts (model.ts). */

import type { TvFilmRow } from "@dashi/ui/tv";
import type { Film } from "../../../src/shared/films/index.ts";
import type { Tracks } from "./menu.ts";
import type { Places } from "./places.ts";
import type { Play, Playing } from "./play/producer.ts";
import type { PlayState, Still } from "./play/shapes.ts";

export interface LibraryNeeds {
  /** The films as the disk has them now. */
  films: () => Promise<Film[]>;
  /** What dashi-play said of a film, once it has (stills.ts); null until then. */
  about: (film: Film) => Still | null;
  places: Pick<Places, "of" | "left">;
  play: Play;
  /** Keeps the screen on, while a film plays. */
  awake: (on: boolean) => void;
  /** Back from the films: out of Library, which keeps running. From a film opened by itself: Library is done. */
  leave: () => void;
  now: () => number;
  /** A line for the log. */
  said?: (line: string) => void;
}

/** A film on its tile. */
export interface FilmTile {
  film: Film;
  /** How far in it was left, and its length then, when it is begun. */
  left: { at: number; length: number } | null;
}

/** The film on the screen. */
export interface FilmShown {
  film: Film;
  /** Its frames' socket; null when there is none to show (it can't be played). */
  socket: string | null;
  state: PlayState;
  at: number;
  length: number | null;
  lineShown: boolean;
  menu: { rows: readonly TvFilmRow[]; at: number } | null;
  /** In its place: why it can't be seen. */
  note: string | null;
  /** Beside how it stands: something to know while it plays (it has no sound here). */
  notice: string | null;
}

export interface LibraryView {
  scene: "films" | "film";
  tiles: readonly FilmTile[];
  /** The tile with the ring. */
  at: number;
  /** Still being read from the disk. */
  reading: boolean;
  shown: FilmShown | null;
}

/** The film that is open, as the model keeps it. */
export interface Open {
  film: Film;
  playing: Playing | null;
  state: PlayState;
  at: number;
  length: number | null;
  tracks: Tracks | null;
  menu: number | null;
  note: string | null;
  notice: string | null;
  kept: number;
  /** The pictures dashi-play left out so far. */
  dropped: number;
}

/** What may be asked of the open film from outside its keys (the bus): `to` is a place in it, in seconds. */
export type MediaAsk = "play" | "pause" | "toggle" | "stop" | { to: number };
