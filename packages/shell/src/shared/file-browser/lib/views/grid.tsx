/**
 * The icon view: tiles in rows that fill the width. The rows are the scroll
 * column's children (Metal lays out only the ones near the viewport), and
 * the number of columns comes from the width the view is laid out at; the
 * store hears it, so ← → ↑ ↓ move by place and by row (selection.ts). The
 * measures, and what of a cell is the item, are grid-places.ts.
 */

import { CLEAR, OPACITY, pill, RADIUS, SPACE, TYPE, useColors, useDark, useTextScale, useTextSize, WindowFocusContext } from "@dashios/ui";
import { Image, ScrollView, Svg, Text, View } from "@mirinjs/metal";
import { useContext, useMemo, useState, useSyncExternalStore } from "react";
import type { FileItem } from "../../../files/index.ts";
import { useFiles, useFilesState } from "../../context.ts";
import { dropLook, useDropTarget } from "../../drop.ts";
import { FileIcon } from "../../file-icon.tsx";
import { LINK_BADGE } from "../../glyphs.ts";
import { fitMiddle, tileName } from "../../tile-name.ts";
import { dragPaths } from "../drag.ts";
import { iconFor, previewFor, thumbnails } from "../icons.ts";
import { marqueeOf } from "../marquee/of.ts";
import {
  columnsFor,
  type GridMeasures,
  gridHeight,
  gridInset,
  gridMeasures,
  itemParts,
  NAME_GAP,
  NAME_PAD_X,
  NAME_PAD_Y,
  PADDING,
  PICTURE,
  PICTURE_TOP,
  ROW_GAP,
  TILE_WIDTH,
  tileRects,
} from "./grid-places.ts";
import { RenameInPlace } from "./rename-field.tsx";

/** The room the "where" line has under a tile `tileWidth` wide, in ems of its caption type `size` (11 at the default: 90 px). */
const whereRoom = (tileWidth: number, size: number): number => (tileWidth - SPACE.button) / size;
/** The "where" line's room at the default text size. */
const WHERE_ROOM = whereRoom(TILE_WIDTH, TYPE.caption.size);
/** A link's mark on its picture: an arrow in a small round. */
const LINK_MARK = { size: 18, glyph: 11 } as const;

/** A search result's folder, its middle taken out once to fit under the tile (never cut again at its end). */
export const whereLine = (where: string, room = WHERE_ROOM): string => fitMiddle(where, room);

/** The arrow on a link's picture: a mark, not a control (IC-3). */
function LinkMark() {
  const colors = useColors();
  return (
    <View
      style={{
        position: "absolute",
        left: 0,
        bottom: 0,
        width: LINK_MARK.size,
        height: LINK_MARK.size,
        borderRadius: pill(LINK_MARK.size),
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.menu,
        borderWidth: SPACE.px,
        borderColor: colors.separator,
      }}
    >
      <Svg markup={LINK_BADGE} size={LINK_MARK.glyph} color={colors.text} />
    </View>
  );
}

/** What makes a view part of the item: its press, its drag, its menu. */
type Grip = Pick<React.ComponentProps<typeof View>, "dragFiles" | "onPointer" | "onPress" | "onContextMenu">;

function Tile({
  item,
  selected,
  dimmed,
  height,
  m,
  selection,
  renaming,
}: {
  item: FileItem;
  selected: boolean;
  dimmed: boolean;
  height: number;
  /** The grid's measures at the text size in use. */
  m: GridMeasures;
  selection: readonly string[];
  renaming: boolean;
}) {
  const colors = useColors();
  const dark = useDark();
  const { store, actions } = useFiles();
  // A thumbnail made since (thumbnailer.ts) is found on the next look.
  const made = useSyncExternalStore(thumbnails(store.env.cache).subscribe, thumbnails(store.env.cache).getVersion);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `made` says when to look in the cache again
  const picture = useMemo(() => previewFor(item, 128, store.env.cache), [item, store.env.cache, made]);
  const drop = useDropTarget(item.kind === "folder" ? item.path : null);
  // The icon and the name are the item (D111): a press on either is the item's (it drags it, and the listing around
  // hears none of it, so no marquee starts there); a press on the rest of the cell is one on empty space.
  const grip: Grip = {
    dragFiles: { paths: dragPaths(item.path, selection), icon: picture ?? iconFor(item, dark, store.emblems) },
    onPointer: marqueeOf(store).itemPointer,
    onPress: (event) => {
      store.click(item, event.modifiers);
      actions.refocus();
    },
  };
  const { menu } = actions;
  if (menu)
    grip.onContextMenu = (point: { x: number; y: number }) => {
      store.contextOn(item);
      menu(point, "item");
    };
  // Under the pointer, and chosen, the icon's tile is washed neutral; a chosen name is the accent's pill (CO-9).
  const hover = colors.button;
  const tile = { width: PICTURE, height: PICTURE, borderRadius: RADIUS.row, backgroundColor: selected ? hover : CLEAR, hoverBackgroundColor: hover };
  return (
    <View
      testID={`cell:${item.path}`}
      // Files dropped anywhere on a folder's cell go into it.
      {...drop.props}
      style={{
        width: m.tileWidth,
        height,
        flexShrink: 0,
        alignItems: "center",
        paddingTop: PICTURE_TOP,
        gap: NAME_GAP,
        borderRadius: RADIUS.control,
        // Cut, waiting for Paste: half there; a hidden file a little less there.
        opacity: dimmed ? OPACITY.half : item.hidden ? OPACITY.faint : 1,
        ...dropLook(colors, drop.over, RADIUS.control),
      }}
    >
      <View testID={`item:${item.path}`} {...grip} style={{ ...tile, alignItems: "center", justifyContent: "center" }}>
        {picture ? (
          <Image source={picture} resizeMode="contain" style={{ width: PICTURE, height: PICTURE, borderRadius: RADIUS.thumb }} />
        ) : (
          <FileIcon item={item} size={PICTURE} emblems={store.emblems} />
        )}
        {item.isLink && <LinkMark />}
      </View>
      <TileName item={item} selected={selected} renaming={renaming} grip={grip} hover={hover} m={m} />
    </View>
  );
}

/** A tile's name under its picture (the field it is renamed in), and under it where a search result is. */
function TileName({
  item,
  selected,
  renaming,
  grip,
  hover,
  m,
}: {
  item: FileItem;
  selected: boolean;
  renaming: boolean;
  grip: Grip;
  hover: string;
  m: GridMeasures;
}) {
  const colors = useColors();
  // Text size reaches the name and the "where" line (TY-3, D1253).
  const { type } = useTextScale();
  // The chosen name's pill: the accent under white while the window has focus, the neutral wash under the text without.
  const focused = useContext(WindowFocusContext);
  const pillGround = !selected ? CLEAR : focused ? colors.selection : colors.selectionWash;
  const words = !selected ? colors.text : focused ? colors.onAccent : colors.onSelection;
  return (
    <View style={{ width: m.nameBox, alignItems: "center" }}>
      {renaming ? (
        <RenameInPlace item={item} width={m.nameBox} />
      ) : (
        <View
          testID={`name:${item.path}`}
          {...grip}
          style={{
            maxWidth: m.nameBox,
            paddingHorizontal: NAME_PAD_X,
            paddingVertical: NAME_PAD_Y,
            borderRadius: RADIUS.row,
            backgroundColor: pillGround,
            hoverBackgroundColor: selected ? pillGround : hover,
            ...(item.where !== undefined ? { height: m.nameHeight } : {}),
          }}
        >
          <Text style={{ fontSize: m.nameSize, lineHeight: m.nameLine, color: words, textAlign: "center" }}>{tileName(item.name, m.nameRoom)}</Text>
        </View>
      )}
      {item.where !== undefined && (
        <Text numberOfLines={1} style={{ fontSize: type.caption.size, color: colors.textMuted, textAlign: "center" }}>
          {whereLine(item.where, whereRoom(m.tileWidth, type.caption.size))}
        </Text>
      )}
    </View>
  );
}

export function Grid({ items, empty }: { items: readonly FileItem[]; empty: React.ReactNode }) {
  const { store } = useFiles();
  const state = useFilesState();
  const [width, setWidth] = useState(0);
  // The cells grow with the names they hold at the text size in use (TY-3, D1253).
  const m = gridMeasures(useTextSize());
  const columns = columnsFor(width, m);
  const rows = useMemo(() => {
    const out: FileItem[][] = [];
    for (let at = 0; at < items.length; at += columns) out.push(items.slice(at, at + columns));
    return out;
  }, [items, columns]);
  const tall = items.some((item) => item.where !== undefined);
  const height = tall ? m.tallTileHeight : m.tileHeight;
  const chosen = new Set(state.selection);
  const cut = new Set(state.clipboard?.cut ? state.clipboard.paths : []);
  // Where the cells are, and in each the icon and the name a marquee must touch (lib/marquee/).
  const rects = useMemo(() => tileRects(items.length, width, height, m), [items.length, width, height, m]);
  const parts = useMemo(
    () => items.map((item, at) => itemParts(item.name, rects[at] ?? { x: 0, y: 0, width: 0, height: 0 }, tall, m)),
    [items, rects, tall, m],
  );
  marqueeOf(store).model =
    items.length === 0
      ? null
      : {
          contentHeight: gridHeight(items.length, width, height, m),
          paths: items.map((item) => item.path),
          rects,
          parts,
        };
  return (
    <View
      testID="grid"
      onLayout={(bounds) => {
        if (Math.round(bounds.width) !== width) setWidth(Math.round(bounds.width));
        store.setLayout({ columns: columnsFor(bounds.width, m), page: Math.max(1, Math.floor((bounds.height - 2 * PADDING) / (height + ROW_GAP))) });
      }}
      style={{ flex: 1, minHeight: 0 }}
    >
      {items.length === 0 ? (
        empty
      ) : (
        <ScrollView
          testID="grid:rows"
          // Where it is and how far it is scrolled, for a marquee and the keyboard's item (lib/marquee/place.ts).
          {...marqueeOf(store).place.props}
          style={{ flex: 1, flexDirection: "column", paddingVertical: PADDING, paddingHorizontal: gridInset(width, m), gap: ROW_GAP }}
        >
          {rows.map((row) => (
            <View key={row[0]?.path} style={{ flexDirection: "row", flexShrink: 0, height, gap: 0 }}>
              {row.map((item) => (
                <Tile
                  key={item.path}
                  item={item}
                  selected={chosen.has(item.path)}
                  dimmed={cut.has(item.path)}
                  height={height}
                  m={m}
                  selection={state.selection}
                  renaming={state.renaming === item.path}
                />
              ))}
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}
