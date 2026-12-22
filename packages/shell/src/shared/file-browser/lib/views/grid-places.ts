/**
 * The icon view's measures, and where its items are: a cell for each, in
 * rows that fill the width, and in the cell the two parts that are the
 * item, as in the Finder: the icon and the name, at the name's own width
 * (D111). A press on either drags the file; the rest of the cell is empty
 * space to a press (a marquee starts there), and a marquee takes the item
 * when it touches either part. Files dropped anywhere on a folder's cell go
 * into it. Pure.
 */

import { scaled, TYPE, typeAt } from "@dashios/ui";
import { textWidth, tileName } from "../../tile-name.ts";
import type { Rect } from "../marquee/geometry.ts";

export const TILE_WIDTH = 104;
export const TILE_HEIGHT = 98;
/** Search results and Recents show where each item is, one line more. */
export const TALL_TILE_HEIGHT = 114;
export const PICTURE = 56;
/** The picture starts this far under the cell's top, and the name this far under the picture. */
export const PICTURE_TOP = 6;
export const NAME_GAP = 4;
export const ROW_GAP = 4;
export const PADDING = 10;
/** The widest a name's box is: the cell less 5 each side. */
export const NAME_BOX = TILE_WIDTH - 10;
/** A name's box is this much wider than its words, and this much taller. */
export const NAME_PAD_X = 5;
export const NAME_PAD_Y = 1;
export const NAME_LINE = 15;
/** A name's type at the default text size (TYPE.secondary, 12). */
export const NAME_SIZE = TYPE.secondary.size;
/** The room a name has on each of its two lines under a tile, in ems of its 12 px type: 84 px. */
export const NAME_ROOM = (TILE_WIDTH - 20) / NAME_SIZE;
/** A name's two lines (15 each) and its 1 px above and below: a search result's path sits under them, at one height in a row. */
export const NAME_HEIGHT = 2 * NAME_LINE + 2 * NAME_PAD_Y;
/** The "where" line under a search result's name. */
const WHERE_LINE = TALL_TILE_HEIGHT - TILE_HEIGHT;

/**
 * The icon view's measures at a text size (TY-3, D1253): the picture keeps its 56; a name's type, its lines, the
 * "where" line and the cell's width grow with the size, so a name keeps its room in ems and its two lines.
 */
export interface GridMeasures {
  tileWidth: number;
  tileHeight: number;
  tallTileHeight: number;
  nameBox: number;
  nameLine: number;
  nameHeight: number;
  /** A name's type, and its room on each line in ems of it. */
  nameSize: number;
  nameRoom: number;
}

const measured = new Map<number, GridMeasures>();

/** The icon view's measures at text size `size` (1: the measures above). */
export function gridMeasures(size: number): GridMeasures {
  const known = measured.get(size);
  if (known) return known;
  const tileWidth = scaled(TILE_WIDTH, size);
  const nameLine = scaled(NAME_LINE, size);
  const nameHeight = 2 * nameLine + 2 * NAME_PAD_Y;
  const tileHeight = PICTURE_TOP + PICTURE + NAME_GAP + nameHeight;
  const nameSize = typeAt(size).secondary.size;
  const m = {
    tileWidth,
    tileHeight,
    tallTileHeight: tileHeight + scaled(WHERE_LINE, size),
    nameBox: tileWidth - 10,
    nameLine,
    nameHeight,
    nameSize,
    nameRoom: (tileWidth - 20) / nameSize,
  };
  measured.set(size, m);
  return m;
}

/** The measures at the default text size. */
const STANDARD = gridMeasures(1);

/** How many tiles fit across `width`. */
export const columnsFor = (width: number, m: GridMeasures = STANDARD): number => Math.max(1, Math.floor((width - 2 * PADDING) / m.tileWidth));

/** The grid's side inset at `width`: the padding, and half of what the whole tiles leave, so the rows sit in the middle. */
export const gridInset = (width: number, m: GridMeasures = STANDARD): number =>
  width <= 0 ? PADDING : PADDING + Math.max(0, Math.floor((width - 2 * PADDING - columnsFor(width, m) * m.tileWidth) / 2));

/** Where each of `count` cells is, in the pixels of what scrolls (the rows' column, its padding included), `height` tall, at `width`. */
export function tileRects(count: number, width: number, height: number, m: GridMeasures = STANDARD): Rect[] {
  const columns = columnsFor(width, m);
  const inset = gridInset(width, m);
  return Array.from({ length: count }, (_, at) => ({
    x: inset + (at % columns) * m.tileWidth,
    y: PADDING + Math.floor(at / columns) * (height + ROW_GAP),
    width: m.tileWidth,
    height,
  }));
}

/** How tall `count` tiles are with their padding: what the rows' column scrolls over. */
export function gridHeight(count: number, width: number, height: number, m: GridMeasures = STANDARD): number {
  const rows = Math.ceil(count / columnsFor(width, m));
  return 2 * PADDING + rows * height + Math.max(0, rows - 1) * ROW_GAP;
}

/**
 * The item in the cell `cell`: its picture, and its name's box under it, in
 * the middle, as wide as its longest line (estimated: tile-name.ts, a
 * little over). `tall` cells (search results) keep two lines for every name.
 */
export function itemParts(name: string, cell: Rect, tall = false, m: GridMeasures = STANDARD): Rect[] {
  const lines = tileName(name, m.nameRoom).split("\n");
  const words = Math.ceil(Math.max(...lines.map((line) => textWidth(line))) * m.nameSize);
  const width = Math.min(m.nameBox, words + 2 * NAME_PAD_X);
  const top = cell.y + PICTURE_TOP;
  return [
    { x: cell.x + (m.tileWidth - PICTURE) / 2, y: top, width: PICTURE, height: PICTURE },
    {
      x: cell.x + (m.tileWidth - width) / 2,
      y: top + PICTURE + NAME_GAP,
      width,
      height: tall ? m.nameHeight : lines.length * m.nameLine + 2 * NAME_PAD_Y,
    },
  ];
}
