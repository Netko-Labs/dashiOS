/** An app's page and its grid on a TV (D1716): the ring's steps, the rows that show, and what the page says. */

import { expect, test } from "bun:test";
import { render, View } from "@mirinjs/metal";
import { useState } from "react";
import { gridMove, gridWindow, TV_GRID, TvGrid, type TvKey, TvPage, TvPageNote } from "../src/tv/index.ts";
import { fakeHost, layOut } from "./host.ts";
import { windowKey } from "./support/controls-view.ts";
import { settle } from "./support/time.ts";

test("the ring steps along a grid and stops at its edges", () => {
  // 12 tiles, 5 across: rows of 5, 5 and 2.
  expect(gridMove(0, "right", 12, 5)).toBe(1);
  expect(gridMove(4, "right", 12, 5)).toBe(4);
  expect(gridMove(5, "left", 12, 5)).toBe(5);
  expect(gridMove(6, "left", 12, 5)).toBe(5);
  expect(gridMove(2, "up", 12, 5)).toBe(2);
  expect(gridMove(7, "up", 12, 5)).toBe(2);
  expect(gridMove(2, "down", 12, 5)).toBe(7);
  expect(gridMove(11, "right", 12, 5)).toBe(11);
  expect(gridMove(11, "down", 12, 5)).toBe(11);
});

test("Down over a short last row goes to its last tile", () => {
  expect(gridMove(9, "down", 12, 5)).toBe(11);
  expect(gridMove(5, "down", 12, 5)).toBe(10);
});

test("a ring past the end, or on nothing, is brought back in", () => {
  expect(gridMove(40, "left", 12, 5)).toBe(10);
  expect(gridMove(3, "down", 0, 5)).toBe(0);
});

test("the rows stand still until the ring leaves them", () => {
  // 30 tiles, 5 across, 2 rows showing.
  expect(gridWindow(0, 4, 30, 5, 2)).toBe(0);
  expect(gridWindow(0, 9, 30, 5, 2)).toBe(0);
  expect(gridWindow(0, 10, 30, 5, 2)).toBe(1);
  expect(gridWindow(1, 7, 30, 5, 2)).toBe(1);
  expect(gridWindow(1, 2, 30, 5, 2)).toBe(0);
  expect(gridWindow(3, 29, 30, 5, 2)).toBe(4);
  // A list that got shorter: the window comes back with it.
  expect(gridWindow(4, 0, 7, 5, 2)).toBe(0);
  expect(gridWindow(4, 6, 7, 5, 2)).toBe(0);
});

const tiles = (count: number) => Array.from({ length: count }, (_, index) => ({ id: `t${index}`, name: `Tile ${index}`, picture: () => <View /> }));

function page(count: number) {
  const host = fakeHost();
  const keys: TvKey[] = [];
  function Page() {
    const [at, setAt] = useState(0);
    const onKey = (key: TvKey): void => {
      keys.push(key);
      if (key.kind === "move") setAt((now) => gridMove(now, key.direction, count, TV_GRID.columns));
    };
    return (
      <TvPage title="Files" where="Home" time="9:41" hint="Back goes up" count={`${at + 1} of ${count}`} onKey={onKey}>
        {count > 0 ? <TvGrid tiles={tiles(count)} at={at} onPress={() => {}} /> : <TvPageNote words="Nothing here" />}
      </TvPage>
    );
  }
  const root = render(<Page />, host.transport);
  /** The window's size, as the host says it once it has laid the page out. */
  const laidOut = async (): Promise<void> => {
    await settle();
    layOut(host, root.nodeId("tv-page"), 1920, 1080);
    await settle();
  };
  const press = async (...names: string[]): Promise<void> => {
    await settle();
    for (const name of names) host.emit(windowKey(root.nodeId("tv-page") ?? "", name) as Parameters<typeof host.emit>[0]);
    await settle();
  };
  const shows = (testID: string): boolean => root.nodeId(testID) !== undefined;
  const says = (words: string): boolean => host.last().includes(JSON.stringify(words));
  return { root, keys, laidOut, press, shows, says };
}

test("a page says its title, where it is, the time and what the buttons do", async () => {
  const { root, laidOut, says } = page(3);
  await laidOut();
  expect(["Files", "Home", "9:41", "Back goes up", "1 of 3", "Tile 0"].filter((words) => !says(words))).toEqual([]);
  root.unmount();
});

test("the page hears the remote's keys, and the grid shows the rows round the ring", async () => {
  const { root, keys, laidOut, press, shows, says } = page(23);
  expect(shows("tv-grid")).toBe(false);
  await laidOut();
  expect([shows("tv-tile-t0"), shows("tv-tile-t9"), shows("tv-tile-t10"), shows("tv-ring")]).toEqual([true, true, false, true]);
  await press("down", "down", "right");
  expect(keys.map((key) => key.kind)).toEqual(["move", "move", "move"]);
  // The ring is on tile 11, in the third row: the second and third show.
  expect([says("12 of 23"), shows("tv-tile-t4"), shows("tv-tile-t5"), shows("tv-tile-t14"), shows("tv-tile-t15")]).toEqual([true, false, true, true, false]);
  await press("up");
  // Back in the second row, which still shows: nothing moves.
  expect([shows("tv-tile-t5"), shows("tv-tile-t14")]).toEqual([true, true]);
  await press("enter", "escape");
  expect(keys.slice(4)).toEqual([
    { kind: "choose", held: false },
    { kind: "back", held: false },
  ]);
  root.unmount();
});

test("a page with nothing to show says so", async () => {
  const { root, laidOut, shows, says } = page(0);
  await laidOut();
  expect([shows("tv-grid"), says("Nothing here")]).toEqual([false, true]);
  root.unmount();
});
