/**
 * Files on a TV, drawn (model.ts): `@dashi/ui/tv`'s page and its grid, a place as its folder and a file as its
 * picture where it has one. The same store, icons and thumbnails as the desktop's window.
 */

import { pill, useColors } from "@dashi/ui";
import { TvGrid, type TvGridTile, TvPage, TvPageNote } from "@dashi/ui/tv";
import { Image, Svg, View } from "@mirinjs/metal";
import { type ReactNode, useEffect, useState, useSyncExternalStore } from "react";
import { FileIcon } from "../../../../src/shared/file-browser/file-icon.tsx";
import { sidebarGlyph } from "../../../../src/shared/file-browser/glyphs.ts";
import { useFilePicture } from "../../../../src/shared/file-browser/picture.ts";
import type { FilesStore } from "../../../../src/shared/file-browser/store.ts";
import { tileName } from "../../../../src/shared/file-browser/tile-name.ts";
import type { FileItem } from "../../../../src/shared/files/index.ts";
import { formatTimeBare, useClockPrefs, useMinuteClock } from "../../../../src/shared/time/index.ts";
import { TvFiles } from "./model.ts";
import type { TvPlace } from "./places.ts";

/** The bottom line, in the remote's own names for its buttons (docs/tv/design.md, "The remote"). */
const HINTS = { places: "Center opens  ·  Back goes to the home screen", folder: "Center opens  ·  Back goes up" } as const;

/** The glyph's share of its disc. */
const DRIVE_GLYPH = 0.5;

export interface FilesTvProps {
  store: FilesStore;
  /** Files opened on a folder: it starts there, not on the Places. */
  inFolder: boolean;
  /** Back from the Places: out of Files, which keeps running. */
  onLeave: () => void;
  /** A file chosen: whether something of the TV's own showed it (Photos, a picture), in place of its desktop app. */
  onShow: (item: FileItem) => boolean;
}

export function FilesTv({ store, inFolder, onLeave, onShow }: FilesTvProps): ReactNode {
  const [files] = useState(() => new TvFiles(store, onLeave, inFolder, onShow));
  useEffect(() => () => files.close(), [files]);
  const view = useSyncExternalStore(files.subscribe, files.getSnapshot);
  const time = formatTimeBare(useMinuteClock(), useClockPrefs());
  const tiles = view.scene === "places" ? view.places.map((place) => placeTile(place, store)) : view.items.map((item) => itemTile(item, store));
  return (
    <TvPage
      title={view.title}
      where={view.where}
      time={time}
      hint={view.notice ?? HINTS[view.scene]}
      {...(tiles.length > 0 ? { count: `${view.at + 1} of ${tiles.length}` } : {})}
      onKey={(key) => files.key(key)}
    >
      {view.note === null ? <TvGrid tiles={tiles} at={view.at} onPress={(index) => files.choose(index)} /> : <TvPageNote words={view.note} />}
    </TvPage>
  );
}

function placeTile(place: TvPlace, store: FilesStore): TvGridTile {
  const { drive, location } = place;
  const path = location.kind === "folder" ? location.path : "";
  return {
    id: place.id,
    name: place.name,
    picture: (size) =>
      drive ? (
        <Drive glyph={drive} size={size} />
      ) : (
        <FileIcon item={{ kind: "folder", mime: "inode/directory", path, name: place.name }} size={size} emblems={store.emblems} />
      ),
  };
}

/** A drive has no icon of Dashi's yet: the sidebar's glyph for it, on a disc as the home's tiles wear theirs. */
function Drive({ glyph, size }: { glyph: "usb" | "drive"; size: number }): ReactNode {
  const colors = useColors();
  return (
    <View style={{ width: size, height: size, borderRadius: pill(size), alignItems: "center", justifyContent: "center", backgroundColor: colors.button }}>
      <Svg markup={sidebarGlyph(glyph)} size={size * DRIVE_GLYPH} color={colors.text} />
    </View>
  );
}

const itemTile = (item: FileItem, store: FilesStore): TvGridTile => ({
  id: item.path,
  name: item.name,
  fit: (room, lines) => tileName(item.name, room, lines),
  faint: item.hidden,
  picture: (size) => <Picture item={item} size={size} store={store} />,
});

/** The file's own picture where there is one (a photo, a film's frame), else its icon. */
function Picture({ item, size, store }: { item: FileItem; size: number; store: FilesStore }): ReactNode {
  const picture = useFilePicture(item, size, store.env.cache);
  if (picture === null) return <FileIcon item={item} size={size} emblems={store.emblems} />;
  return <Image source={picture} resizeMode="contain" style={{ width: size, height: size }} />;
}
