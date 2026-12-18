/** Packages on a TV (D1718): the shelves, a shelf's apps, Search, and Back up the pages and out. */

import { expect, test } from "bun:test";
import { BACK, CENTER, MOVE, packages } from "./support/tv-packages.ts";

test("the shelves come first, and Back from them leaves Packages running", async () => {
  const { said, view, press, names } = packages();
  expect([view().title, view().where, view().hint]).toEqual(["Packages", "Apps from Flathub", "Center opens  ·  Back goes to the home screen"]);
  expect(names()).toEqual(["Recommended", "Trending", "Popular", "New", "Categories", "Installed", "Updates", "Search"]);
  await press(BACK);
  expect(said).toEqual(["leave"]);
});

test("a shelf is a grid of its apps, and Back returns to the tile it was opened from", async () => {
  const { said, view, press, names, at } = packages();
  await press(MOVE("right"), CENTER);
  expect([view().title, view().where, names()]).toEqual(["Trending", "Packages", ["VLC", "mpv", "Maps"]]);
  await press(MOVE("right"), MOVE("right"), MOVE("right"));
  expect(at()).toBe(2);
  await press(BACK);
  expect([view().title, at()]).toEqual(["Packages", 1]);
  // Asked once: going in again shows what was answered.
  await press(CENTER);
  expect(said.filter((line) => line === "collection trending")).toHaveLength(1);
});

test("the categories are a shelf of shelves", async () => {
  const { view, press, names } = packages();
  await press(MOVE("right"), MOVE("right"), MOVE("right"), MOVE("right"), CENTER);
  expect([view().title, names().length, names()[3]]).toEqual(["Categories", 10, "Games"]);
  await press(MOVE("right"), MOVE("right"), MOVE("right"), CENTER);
  expect([view().title, view().where, names()]).toEqual(["Games", "Packages  ›  Categories", ["VLC"]]);
});

test("Search types a name with the keys, finds it on Flathub, and Back erases before it leaves", async () => {
  const { said, view, press, names } = packages();
  await press(MOVE("down"), MOVE("right"), MOVE("right"), CENTER);
  expect([view().title, view().where, view().hint, names()]).toEqual(["Search", "Packages", "Center types  ·  Back erases, then goes up", [""]]);
  // The ring starts on "a": Center types it. A real keyboard types too.
  await press(CENTER, { kind: "text", text: "b" }, BACK, BACK);
  expect([view().title, names()]).toEqual(["Search", [""]]);
  await press({ kind: "text", text: "vlc" });
  // Down to the wide keys and along to the last one, Search.
  await press(MOVE("down"), MOVE("down"), MOVE("down"), ...Array.from({ length: 8 }, () => MOVE("right")), CENTER);
  expect([said.at(-1), view().title, view().where, names()]).toEqual(["search vlc", "“vlc”", "Packages  ›  Search", ["VLC"]]);
  // Back from what was found: the words are still typed.
  await press(BACK);
  expect([view().title, names()]).toEqual(["Search", ["vlc"]]);
  await press(BACK, BACK, BACK, BACK);
  expect([view().title, said.includes("leave")]).toEqual(["Packages", false]);
});

test("a button kept down says it once", async () => {
  const { said, view, press } = packages();
  await press(CENTER);
  await press({ kind: "back", held: true }, { kind: "choose", held: true });
  expect([view().title, said]).toEqual(["Recommended", []]);
});
