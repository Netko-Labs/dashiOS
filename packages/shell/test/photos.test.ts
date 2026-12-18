/** Photos on a TV (D1720): the albums found under Pictures, the pages and the ring, a picture's file, and the slideshow. */

import { expect, test } from "bun:test";
import type { TvKey } from "@dashi/ui/tv";
import { ALBUM_DEPTH, findAlbums, picturesOf } from "../apps/photos/lib/albums.ts";
import { LINE_MS } from "../apps/photos/lib/foot-line.ts";
import { SLIDE_MS, TvPhotos } from "../apps/photos/lib/model.ts";
import type { PhotosStart } from "../apps/photos/lib/types.ts";
import type { FileItem } from "../src/shared/files/index.ts";
import { fakeClockEachTest, settle } from "./support/time.ts";

const clock = fakeClockEachTest();

const PICTURES = "/home/alex/Pictures";
const file = (path: string, mtime: number, mime = "image/jpeg"): FileItem =>
  ({ path, name: path.split("/").pop() ?? "", kind: "file", mime, mtime, size: 2_000_000, hidden: false, isLink: false }) as FileItem;
const folder = (path: string, more: Partial<FileItem> = {}): FileItem =>
  ({ path, name: path.split("/").pop() ?? "", kind: "folder", mime: "inode/directory", mtime: 0, hidden: false, isLink: false, ...more }) as FileItem;

const TREE: Readonly<Record<string, FileItem[]>> = {
  [PICTURES]: [
    folder(`${PICTURES}/Holiday`),
    folder(`${PICTURES}/Garden`),
    folder(`${PICTURES}/.thumbs`, { hidden: true }),
    folder(`${PICTURES}/Linked`, { isLink: true }),
    folder(`${PICTURES}/Papers`),
    file(`${PICTURES}/b.jpg`, 20),
    file(`${PICTURES}/a.jpg`, 10),
    file(`${PICTURES}/notes.txt`, 99, "text/plain"),
  ],
  [`${PICTURES}/Holiday`]: [
    folder(`${PICTURES}/Holiday/Day 1`),
    file(`${PICTURES}/Holiday/sea.jpg`, 300),
    file(`${PICTURES}/Holiday/raw.cr2`, 310, "image/x-canon-cr2"),
  ],
  [`${PICTURES}/Holiday/Day 1`]: [file(`${PICTURES}/Holiday/Day 1/boat.png`, 500, "image/png")],
  [`${PICTURES}/Garden`]: [file(`${PICTURES}/Garden/rose.jpg`, 400)],
  [`${PICTURES}/.thumbs`]: [file(`${PICTURES}/.thumbs/x.jpg`, 900)],
  [`${PICTURES}/Linked`]: [file(`${PICTURES}/Linked/y.jpg`, 900)],
  [`${PICTURES}/Papers`]: [file(`${PICTURES}/Papers/bill.pdf`, 900, "application/pdf")],
};
const read = async (path: string): Promise<FileItem[]> => TREE[path] ?? [];

test("an album is a folder under Pictures that holds pictures: Pictures first, then the newest", async () => {
  const albums = await findAlbums(PICTURES, "Pictures", read);
  expect(albums.map((album) => [album.name, album.count, album.cover.name])).toEqual([
    ["Pictures", 2, "b.jpg"],
    ["Day 1", 1, "boat.png"],
    ["Garden", 1, "rose.jpg"],
    // A camera's raw file is a picture too: it is named in the grid, and it is the newest here.
    ["Holiday", 2, "raw.cr2"],
  ]);
});

test("folders are looked into only so deep", async () => {
  const deep = (level: number): string => `${PICTURES}${Array.from({ length: level }, (_, index) => `/d${index + 1}`).join("")}`;
  const tree = Object.fromEntries(Array.from({ length: 6 }, (_, level) => [deep(level), [folder(deep(level + 1)), file(`${deep(level)}/p.jpg`, level + 1)]]));
  const albums = await findAlbums(PICTURES, "Pictures", async (path) => tree[path] ?? []);
  expect(albums).toHaveLength(ALBUM_DEPTH + 1);
});

test("an album's pictures go oldest first, and by name where they tie", () => {
  const items = [file("/p/img10.jpg", 5), file("/p/img9.jpg", 5), file("/p/first.jpg", 1), folder("/p/more"), file("/p/.hidden.jpg", 0)];
  expect(picturesOf([...items, { ...file("/p/secret.jpg", 0), hidden: true }]).map((item) => item.name)).toEqual([
    ".hidden.jpg",
    "first.jpg",
    "img9.jpg",
    "img10.jpg",
  ]);
});

const MOVE = (direction: "up" | "down" | "left" | "right"): TvKey => ({ kind: "move", direction });
const CENTER: TvKey = { kind: "choose", held: false };
const BACK: TvKey = { kind: "back", held: false };

function photos(alone: PhotosStart | null = null, cannot: readonly string[] = []) {
  const said: string[] = [];
  const tv = new TvPhotos(
    {
      albums: () => findAlbums(PICTURES, "Pictures", read),
      pictures: async (path) => picturesOf(await read(path)),
      shown: async (picture) => (cannot.some((name) => picture.path.endsWith(name)) ? null : `shown:${picture.path.split("/").pop()}`),
      awake: (on) => void said.push(on ? "awake" : "asleep"),
      leave: () => void said.push("leave"),
    },
    alone,
  );
  const press = async (...keys: TvKey[]): Promise<void> => {
    // One at a time, as a person presses them: an album is read before its picture is chosen.
    for (const key of keys) {
      tv.key(key);
      await settle();
    }
  };
  return { tv, said, press, view: () => tv.getSnapshot() };
}

test("the albums, an album's pictures, a picture, and Back up each to where the ring was", async () => {
  const { said, press, view } = photos();
  expect(view()).toMatchObject({ scene: "albums", reading: true, albums: [] });
  await settle();
  expect(view()).toMatchObject({ scene: "albums", reading: false, at: 0 });
  await press(MOVE("right"), MOVE("right"), CENTER);
  expect(view()).toMatchObject({ scene: "album", album: { name: "Garden" }, at: 0 });
  expect(view().items.map((item) => item.name)).toEqual(["rose.jpg"]);
  await press(BACK);
  expect(view()).toMatchObject({ scene: "albums", at: 2 });
  await press(MOVE("left"), MOVE("left"), CENTER, MOVE("right"), CENTER);
  expect(view()).toMatchObject({ scene: "picture", at: 1, source: "shown:b.jpg", lineShown: true, playing: false });
  await press(BACK);
  expect(view()).toMatchObject({ scene: "album", at: 1 });
  await press(BACK, BACK);
  expect(said).toEqual(["leave"]);
});

test("Left and Right step through the album and stop at its ends, the next picture made ready ahead", async () => {
  const { press, view } = photos();
  await settle();
  await press(CENTER, CENTER);
  expect(view()).toMatchObject({ scene: "picture", at: 0, source: "shown:a.jpg", ahead: "shown:b.jpg" });
  await press(MOVE("left"));
  expect(view()).toMatchObject({ at: 0, source: "shown:a.jpg" });
  await press(MOVE("right"), MOVE("right"));
  expect(view()).toMatchObject({ at: 1, source: "shown:b.jpg", ahead: null });
});

test("the line at a picture's foot goes after a moment, and a press brings it back", async () => {
  const { press, view } = photos();
  await settle();
  await press(CENTER, CENTER);
  expect(view().lineShown).toBe(true);
  await clock.advance(LINE_MS);
  expect(view().lineShown).toBe(false);
  await press(MOVE("up"));
  expect(view().lineShown).toBe(true);
  await clock.advance(LINE_MS / 2);
  expect(view().lineShown).toBe(true);
});

test("Center plays the album round and keeps the screen on; Center again, or Back, stops it", async () => {
  const { said, press, view } = photos();
  await settle();
  await press(CENTER, CENTER, CENTER);
  expect([view().playing, said]).toEqual([true, ["awake"]]);
  await clock.advance(SLIDE_MS);
  await settle();
  expect(view()).toMatchObject({ at: 1, source: "shown:b.jpg", ahead: "shown:a.jpg", lineShown: false });
  await clock.advance(SLIDE_MS);
  await settle();
  // Round to the first.
  expect(view()).toMatchObject({ at: 0, source: "shown:a.jpg" });
  await press(CENTER);
  expect([view().playing, said]).toEqual([false, ["awake", "asleep"]]);
  await clock.advance(SLIDE_MS * 3);
  await settle();
  expect(view().at).toBe(0);
  await press(CENTER, BACK);
  expect([view().scene, said]).toEqual(["album", ["awake", "asleep", "awake", "asleep"]]);
});

test("out of sight a slideshow stops and lets the screen rest; seen again, the albums are read anew", async () => {
  const { tv, said, press, view } = photos();
  await settle();
  await press(CENTER, CENTER, CENTER);
  tv.seen(false);
  expect([view().playing, said]).toEqual([false, ["awake", "asleep"]]);
  await press(BACK, BACK);
  const before = view().albums;
  tv.seen(true);
  await settle();
  expect(view().albums).not.toBe(before);
  expect(view().albums).toEqual(before);
});

test("a step by hand gives the picture stepped to its whole time", async () => {
  const { press, view } = photos();
  await settle();
  await press(CENTER, CENTER, CENTER);
  await clock.advance(SLIDE_MS - 100);
  await press(MOVE("right"));
  expect(view().at).toBe(1);
  await clock.advance(SLIDE_MS - 100);
  await settle();
  expect(view().at).toBe(1);
  await clock.advance(100);
  await settle();
  expect(view().at).toBe(0);
});

test("a picture that can't be shown says so, and the one before it doesn't stay in its place", async () => {
  const { press, view } = photos(null, ["raw.cr2"]);
  await settle();
  await press(MOVE("down"), MOVE("left"), MOVE("left"), MOVE("left"));
  // Holiday: the last album.
  await press(MOVE("right"), MOVE("right"), MOVE("right"), CENTER, CENTER);
  expect(view()).toMatchObject({ album: { name: "Holiday" }, source: "shown:sea.jpg", cannot: false });
  await press(MOVE("right"));
  expect(view()).toMatchObject({ at: 1, source: null, cannot: true });
});

test("a slideshow passes over a picture that can't be shown", async () => {
  const { press, view } = photos(null, ["raw.cr2"]);
  await settle();
  await press(MOVE("right"), MOVE("right"), MOVE("right"), CENTER, CENTER, CENTER);
  expect(view()).toMatchObject({ album: { name: "Holiday" }, at: 0, playing: true });
  await clock.advance(SLIDE_MS);
  await settle();
  // Past raw.cr2 and round to the first, which never left the screen.
  expect(view()).toMatchObject({ at: 0, source: "shown:sea.jpg", cannot: false });
});

test("a slideshow of nothing that can be shown stays where it is", async () => {
  const { press, view } = photos(null, ["raw.cr2", "sea.jpg"]);
  await settle();
  await press(MOVE("right"), MOVE("right"), MOVE("right"), CENTER, CENTER, CENTER);
  await clock.advance(SLIDE_MS);
  await settle();
  expect(view()).toMatchObject({ playing: true, cannot: true });
});

test("a picture opened by itself shows among its folder's, and Back ends Photos", async () => {
  const start = { folder: `${PICTURES}/Holiday`, name: "Holiday", path: `${PICTURES}/Holiday/raw.cr2` };
  const { said, press, view } = photos({ ...start, path: `${PICTURES}/Holiday/sea.jpg` });
  expect(view()).toMatchObject({ scene: "picture", reading: true, source: null });
  await settle();
  expect(view()).toMatchObject({ scene: "picture", at: 0, source: "shown:sea.jpg", lineShown: true });
  expect(view().items).toHaveLength(2);
  await press(BACK);
  expect(said).toEqual(["leave"]);
});
