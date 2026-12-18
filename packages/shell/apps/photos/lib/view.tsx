/**
 * Photos on a TV, drawn (model.ts): `@dashi/ui/tv`'s page with the albums' covers, an album's pictures filling their
 * tiles, and one picture on the whole screen. A tile's picture is a small copy of the file (tiles.ts); one that has
 * none yet, or can't have one, wears its name.
 */

import { TvPage, TvPageNote, TvPicture, TvPictureName, TvPictures, type TvPictureTile } from "@dashi/ui/tv";
import { Image } from "@mirinjs/metal";
import { type ReactNode, useEffect, useMemo, useSyncExternalStore } from "react";
import { formatCount } from "../../../src/shared/file-browser/format.ts";
import type { FileItem } from "../../../src/shared/files/index.ts";
import { formatTimeBare, useClockPrefs, useMinuteClock } from "../../../src/shared/time/index.ts";
import type { TvPhotos } from "./model.ts";
import type { Tiles } from "./tiles.ts";
import type { PhotosView } from "./types.ts";

/** The bottom line, in the remote's own names for its buttons (docs/tv/design.md, "The remote"). */
const HINTS = {
  albums: "Center opens  ·  Back goes to the home screen",
  none: "Back goes to the home screen",
  empty: "Back goes to the albums",
  still: "Center plays  ·  Left and Right step  ·  Back closes",
  playing: "Center pauses  ·  Back closes",
} as const;

export interface PhotosTvProps {
  photos: TvPhotos;
  /** The tiles' pictures. */
  tiles: Tiles;
  /** The Pictures folder as a person reads it ("~/Pictures"). */
  folder: string;
  locale?: string;
}

/** The day a picture is from, in words. */
const dayOf = (time: number, locale?: string): string =>
  time > 0 ? new Date(time).toLocaleDateString(locale, { year: "numeric", month: "long", day: "numeric" }) : "";

export function PhotosTv({ photos, tiles: made, folder, locale }: PhotosTvProps): ReactNode {
  useEffect(() => () => photos.close(), [photos]);
  const view = useSyncExternalStore(photos.subscribe, photos.getSnapshot);
  const time = formatTimeBare(useMinuteClock(), useClockPrefs());
  const item = view.items[view.at];
  if (view.scene === "picture") {
    return (
      <TvPicture
        source={view.source}
        ahead={view.ahead}
        line={{
          name: item?.name ?? "",
          about: item ? dayOf(item.mtime, locale) : "",
          hint: view.playing ? HINTS.playing : HINTS.still,
          count: view.items.length > 0 ? `${view.at + 1} of ${view.items.length}` : "",
        }}
        lineShown={view.lineShown}
        note={view.cannot && item ? `“${item.name}” can’t be shown on this TV` : null}
        onKey={(key) => photos.key(key)}
      />
    );
  }
  const tiles = view.scene === "albums" ? view.albums.map((album) => albumTile(album, made)) : view.items.map((each) => pictureTile(each, made));
  return (
    <TvPage
      title={view.scene === "albums" ? "Photos" : (view.album?.name ?? "Photos")}
      where={view.scene === "albums" ? "Albums" : `Photos  ›  ${formatCount(view.items.length, "photo")}`}
      time={time}
      hint={hint(view, tiles.length, locale)}
      {...(tiles.length > 0 ? { count: `${view.at + 1} of ${tiles.length}` } : {})}
      onKey={(key) => photos.key(key)}
    >
      {tiles.length > 0 ? (
        <TvPictures tiles={tiles} named={view.scene === "albums"} at={view.at} onPress={(index) => photos.choose(index)} />
      ) : (
        <TvPageNote words={note(view, folder)} />
      )}
    </TvPage>
  );
}

/** The bottom line: in an album the ring's picture, its name and its day; on a page with no tiles, only the way out. */
function hint(view: PhotosView, tiles: number, locale?: string): string {
  const item = view.items[view.at];
  if (view.scene === "album") return item ? `${item.name}  ·  ${dayOf(item.mtime, locale)}` : HINTS.empty;
  return tiles > 0 ? HINTS.albums : HINTS.none;
}

/** What a page says with no tiles: nothing while the disk is read. */
function note(view: PhotosView, folder: string): string {
  if (view.reading) return "";
  return view.scene === "albums" ? `No photos yet. Pictures put in ${folder}, or in a folder inside it, show here.` : "No photos in this album";
}

const albumTile = (album: PhotosView["albums"][number], tiles: Tiles): TvPictureTile => ({
  id: album.path,
  name: album.name,
  note: formatCount(album.count, "photo"),
  picture: (size) => <Cover item={album.cover} size={size} tiles={tiles} />,
});

const pictureTile = (item: FileItem, tiles: Tiles): TvPictureTile => ({
  id: item.path,
  name: item.name,
  picture: (size) => <Cover item={item} size={size} tiles={tiles} />,
});

/** The picture cropped to fill its tile, corners and all; its name while its small copy is made, or when it can't be. */
function Cover({ item, size, tiles }: { item: FileItem; size: { width: number; height: number; radius: number }; tiles: Tiles }): ReactNode {
  // A copy made since is found on the next look.
  const made = useSyncExternalStore(tiles.subscribe, tiles.getVersion);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `made` says when to look again
  const picture = useMemo(() => tiles.get(item), [tiles, item, made]);
  if (picture === null) return <TvPictureName name={item.name} width={size.width} height={size.height} />;
  return <Image source={picture} resizeMode="cover" style={{ width: size.width, height: size.height, borderRadius: size.radius }} />;
}
