/**
 * Library on a TV, drawn (model.ts): `@dashi/ui/tv`'s page with the films' tiles, each a frame from its film over its
 * name and length, and one film on the whole screen with its line. A tile whose frame is not made yet, or can't be,
 * wears its name.
 */

import { TvFilm, TvPage, TvPageNote, TvPictureName, TvPictures, type TvPictureTile } from "@dashi/ui/tv";
import { Image } from "@mirinjs/metal";
import { type ReactNode, useEffect, useMemo, useSyncExternalStore } from "react";
import { formatTimeBare, useClockPrefs, useMinuteClock } from "../../../src/shared/time/index.ts";
import type { TvLibrary } from "./model.ts";
import { REWIND_S } from "./places.ts";
import type { Stills } from "./stills.ts";
import type { FilmShown, FilmTile } from "./types.ts";
import { clockTime, lengthWords, timesWords } from "./words.ts";

/** The bottom line, in the remote's own names for its buttons (docs/tv/design.md, "The remote"). */
const HINTS = {
  films: "Center plays  ·  Back goes to the home screen",
  none: "Back goes to the home screen",
  playing: "Center pauses  ·  Left and Right skip 10 seconds  ·  Up or Down shows more  ·  Back stops",
  paused: "Center plays  ·  Left and Right skip 10 seconds  ·  Up or Down shows more  ·  Back stops",
  menu: "Center chooses  ·  Back closes this list",
  opening: "Back stops",
  note: "Back goes to the films",
  alone: "Back goes back",
} as const;

export interface LibraryTvProps {
  library: TvLibrary;
  stills: Stills;
  /** The Videos folder as a person reads it ("~/Videos"). */
  folder: string;
  /** Library shows one film another app opened, and ends with it. */
  alone?: boolean;
}

export function LibraryTv({ library, stills, folder, alone }: LibraryTvProps): ReactNode {
  useEffect(() => () => library.close(), [library]);
  const view = useSyncExternalStore(library.subscribe, library.getSnapshot);
  // What is learnt of a film (its length, that it can't be played) is said under its name as it comes.
  useSyncExternalStore(stills.subscribe, stills.getVersion);
  const time = formatTimeBare(useMinuteClock(), useClockPrefs());
  if (view.shown) return <Film shown={view.shown} alone={alone === true} onKey={(key) => library.key(key)} />;
  const tiles = view.tiles.map((tile) => filmTile(tile, stills));
  const ring = view.tiles[view.at];
  return (
    <TvPage
      title="Library"
      where="Films"
      time={time}
      hint={
        tiles.length === 0
          ? HINTS.none
          : ring?.left
            ? `Center resumes at ${clockTime(Math.max(0, ring.left.at - REWIND_S))}  ·  Back goes to the home screen`
            : HINTS.films
      }
      {...(tiles.length > 0 ? { count: `${view.at + 1} of ${tiles.length}` } : {})}
      onKey={(key) => library.key(key)}
    >
      {tiles.length > 0 ? (
        <TvPictures tiles={tiles} named at={view.at} onPress={(index) => library.choose(index)} />
      ) : (
        <TvPageNote words={view.reading ? "" : `No films yet. Films put in ${folder}, or in a folder inside it, show here.`} />
      )}
    </TvPage>
  );
}

const hintOf = (shown: FilmShown): string =>
  shown.menu ? HINTS.menu : shown.state === "loading" ? HINTS.opening : shown.state === "playing" ? HINTS.playing : HINTS.paused;

/** How a film that is not playing stands, in a word. */
const STANDS: Readonly<Record<FilmShown["state"], string>> = { loading: "Opening", playing: "", paused: "Paused", ended: "", stopped: "" };

function Film({ shown, alone, onKey }: { shown: FilmShown; alone: boolean; onKey: Parameters<typeof TvFilm>[0]["onKey"] }): ReactNode {
  const about = [STANDS[shown.state], shown.notice ?? ""].filter((words) => words !== "").join("  ·  ");
  return (
    <TvFilm
      socket={shown.socket}
      line={{
        name: shown.film.name,
        about,
        hint: shown.note !== null ? (alone ? HINTS.alone : HINTS.note) : hintOf(shown),
        times: timesWords(shown.at, shown.length),
        progress: shown.length !== null && shown.length > 0 ? shown.at / shown.length : null,
      }}
      lineShown={shown.lineShown}
      menu={shown.menu}
      note={shown.note}
      onKey={onKey}
    />
  );
}

function filmTile(tile: FilmTile, stills: Stills): TvPictureTile {
  const { film, left } = tile;
  return {
    id: film.path,
    name: film.name,
    picture: (size) => <Frame tile={tile} size={size} stills={stills} />,
    ...(left ? { progress: left.at / left.length } : {}),
    // The note is the tile's own to say once the film is known: `Frame` can't, so the line under the name is made here.
    note: noteOf(tile, stills),
  };
}

/** Under a film's name: how much is left of one begun, its length, or that it can't be played here; its folder until that is known. */
function noteOf({ film, left }: FilmTile, stills: Stills): string {
  const known = stills.peek(film);
  if (known && !known.still.playable) return "Can’t be played here";
  if (left) return `${lengthWords(Math.max(0, left.length - left.at))} left`;
  const length = known?.still.length;
  return length ? lengthWords(length) : film.folder;
}

/** A frame from the film cropped to fill its tile; its name while the frame is made, or when there is none. */
function Frame({ tile, size, stills }: { tile: FilmTile; size: { width: number; height: number; radius: number }; stills: Stills }): ReactNode {
  // What is learnt since is found on the next look.
  const made = useSyncExternalStore(stills.subscribe, stills.getVersion);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `made` says when to look again
  const picture = useMemo(() => stills.get(tile.film)?.picture ?? null, [stills, tile.film, made]);
  if (picture === null) return <TvPictureName name={tile.film.name} width={size.width} height={size.height} />;
  return <Image source={picture} resizeMode="cover" style={{ width: size.width, height: size.height, borderRadius: size.radius }} />;
}
