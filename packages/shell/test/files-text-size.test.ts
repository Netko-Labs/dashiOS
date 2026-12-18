// Text size reaches Files (TY-3, D1253): its tiles' names, the list's rows and the location field grow with the words,
// and the layout that places them (columns, rows, a marquee's parts, the crumbs that fit) is measured at the same size.
import { expect, test } from "bun:test";
import { fitCrumbs } from "../src/shared/file-browser/lib/omnibox/crumbs.tsx";
import {
  columnsFor,
  gridMeasures,
  itemParts,
  NAME_HEIGHT,
  NAME_LINE,
  NAME_ROOM,
  TALL_TILE_HEIGHT,
  TILE_HEIGHT,
  TILE_WIDTH,
} from "../src/shared/file-browser/lib/views/grid-places.ts";
import { nameWidth, rowRects } from "../src/shared/file-browser/lib/views/list.tsx";

test("the icon view's measures at Default are the ones it always had", () => {
  const m = gridMeasures(1);
  expect([m.tileWidth, m.tileHeight, m.tallTileHeight, m.nameLine, m.nameHeight, m.nameRoom]).toEqual([
    TILE_WIDTH,
    TILE_HEIGHT,
    TALL_TILE_HEIGHT,
    NAME_LINE,
    NAME_HEIGHT,
    NAME_ROOM,
  ]);
});

test("at Largest a name is 18 on 23-point lines, the tile widens to keep its room in ems, and fewer tiles fit a row", () => {
  const m = gridMeasures(1.5);
  expect(m.nameSize).toBe(18);
  expect(m.nameLine).toBe(23);
  expect(m.tileWidth).toBe(156);
  // The picture keeps its 56: only the name's lines grow the tile.
  expect(m.tileHeight).toBe(TILE_HEIGHT + 2 * (23 - NAME_LINE));
  expect(m.nameRoom).toBeGreaterThanOrEqual(NAME_ROOM);
  expect(columnsFor(800)).toBe(7);
  expect(columnsFor(800, m)).toBe(5);
  // A marquee touches the name where it is drawn: under the picture, as wide as its words at 18.
  const [, name] = itemParts("Documents", { x: 0, y: 0, width: m.tileWidth, height: m.tileHeight }, false, m);
  const [, small] = itemParts("Documents", { x: 0, y: 0, width: TILE_WIDTH, height: TILE_HEIGHT });
  expect(name?.height).toBe(m.nameLine + 2);
  expect(name?.width ?? 0).toBeGreaterThan(small?.width ?? 0);
});

test("the list's rows are measured at the row the Table draws, and a name's width at its type", () => {
  expect(rowRects(2, 400)[1]).toEqual({ x: 5, y: 26, width: 390, height: 26 });
  expect(rowRects(2, 400, 39)[1]).toEqual({ x: 5, y: 39, width: 390, height: 39 });
  expect(nameWidth("Report.pdf", 18)).toBeGreaterThan(nameWidth("Report.pdf"));
});

test("the location field fits fewer crumbs at a larger size in the same room", () => {
  const path = ["Home", "Developer", "dashiOS", "packages", "shell"].map((name) => ({ name }));
  const at = (size: number) => fitCrumbs(path, 300, size).map((crumb) => (crumb.folded ? "…" : crumb.segment.name));
  expect(at(13)).toEqual(["Home", "…", "dashiOS", "packages", "shell"]);
  expect(at(19.5).length).toBeLessThan(at(13).length);
  expect(at(19.5).at(-1)).toBe("shell");
});
