/** Photos on a TV (D1720): the file a picture is drawn from, its tile's copy, what Photos is started with, and where it is listed. */

import { expect, test } from "bun:test";
import { parseArgs } from "../apps/photos/lib/args.ts";
import type { CopyNeeds } from "../apps/photos/lib/copies.ts";
import { MOST_AS_IT_IS, shownWith } from "../apps/photos/lib/shown.ts";
import { TILES_AT_ONCE, Tiles } from "../apps/photos/lib/tiles.ts";
import { FIRST_PARTY, installedSpecs, showCommand } from "../src/shared/apps/index.ts";
import { fittedJpegArgs, tileJpegArgs } from "../src/shared/pictures/index.ts";
import { settle } from "./support/time.ts";

const JPEG = (orientation: number, width: number, height: number): Uint8Array => {
  // SOI, an EXIF block with only the orientation tag (big-endian TIFF), then a baseline frame header.
  const tiff = [0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0];
  const exif = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const app1 = [0xff, 0xe1, ((exif.length + 2) >> 8) & 0xff, (exif.length + 2) & 0xff, ...exif];
  const sof = [0xff, 0xc0, 0, 17, 8, (height >> 8) & 0xff, height & 0xff, (width >> 8) & 0xff, width & 0xff, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1];
  return new Uint8Array([0xff, 0xd8, ...app1, ...sof]);
};

function copies(heads: Readonly<Record<string, Uint8Array>>, magick = true) {
  const ran: string[] = [];
  const files = new Set<string>();
  /** The copies being made: each is done when the test says so. */
  const going: Array<() => void> = [];
  let held = false;
  const needs: CopyNeeds = {
    root: "/cache/photos",
    head: async (path) => heads[path] ?? new Uint8Array(),
    exists: (path) => files.has(path),
    make: magick
      ? async (copy, format, path, out) => {
          ran.push(`${copy} ${format} ${path}`);
          if (held) await new Promise<void>((done) => going.push(done));
          files.add(out);
          return true;
        }
      : null,
  };
  return { needs, shown: shownWith(needs), ran, going, hold: () => void (held = true) };
}
const shower = copies;
const picture = (path: string) => ({ path, mtime: 1000, size: 2_000_000 });

test("an upright picture of a phone's size is drawn from its own file", async () => {
  const { shown, ran } = shower({ "/p/a.jpg": JPEG(1, 4000, 3000) });
  expect(await shown(picture("/p/a.jpg"))).toBe("/p/a.jpg");
  expect(ran).toEqual([]);
});

test("a turned picture, a huge one and one Metal can't read are made into a screen's copy, once", async () => {
  const side = Math.ceil(Math.sqrt(MOST_AS_IT_IS)) + 1;
  const heic = new Uint8Array([0, 0, 0, 24, ...[..."ftypheic"].map((letter) => letter.charCodeAt(0)), 0, 0, 0, 0]);
  const { shown, ran } = shower({ "/p/turned.jpg": JPEG(6, 4000, 3000), "/p/huge.jpg": JPEG(1, side, side), "/p/phone.heic": heic });
  const turned = await shown(picture("/p/turned.jpg"));
  expect(turned).toMatch(/^\/cache\/photos\/[0-9a-f]{40}\.jpg$/);
  expect(await shown(picture("/p/huge.jpg"))).toMatch(/^\/cache\/photos\//);
  expect(await shown(picture("/p/phone.heic"))).toMatch(/^\/cache\/photos\//);
  expect(ran).toEqual(["screen jpeg /p/turned.jpg", "screen jpeg /p/huge.jpg", "screen heic /p/phone.heic"]);
  // The copy is there now.
  expect(await shown(picture("/p/turned.jpg"))).toBe(turned);
  expect(ran).toHaveLength(3);
});

test("what nothing here reads can't be shown; without ImageMagick a turned picture is drawn as it lies", async () => {
  const heads = { "/p/raw.cr2": new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]), "/p/turned.jpg": JPEG(6, 400, 300) };
  expect(await shower(heads).shown(picture("/p/raw.cr2"))).toBeNull();
  expect(await shower(heads, false).shown(picture("/p/turned.jpg"))).toBe("/p/turned.jpg");
  const heic = new Uint8Array([0, 0, 0, 24, ...[..."ftypheic"].map((letter) => letter.charCodeAt(0)), 0, 0, 0, 0]);
  expect(await shower({ "/p/phone.heic": heic }, false).shown(picture("/p/phone.heic"))).toBeNull();
});

test("a tile's picture is a small copy made when the tile is first drawn, and kept", async () => {
  const { needs, ran } = copies({ "/p/a.jpg": JPEG(6, 4000, 3000), "/p/raw.cr2": new Uint8Array(16) });
  const tiles = new Tiles(needs);
  let told = 0;
  tiles.subscribe(() => void (told += 1));
  expect(tiles.get(picture("/p/a.jpg"))).toBeNull();
  expect(tiles.get(picture("/p/a.jpg"))).toBeNull();
  await settle();
  expect([ran, told, tiles.getVersion()]).toEqual([["tile jpeg /p/a.jpg"], 1, 1]);
  expect(tiles.get(picture("/p/a.jpg"))).toMatch(/^\/cache\/photos\/[0-9a-f]{40}\.jpg$/);
  // A camera's raw file has none, and is not tried again.
  expect(tiles.get(picture("/p/raw.cr2"))).toBeNull();
  await settle();
  expect(tiles.get(picture("/p/raw.cr2"))).toBeNull();
  await settle();
  expect(ran).toHaveLength(1);
  // Another Photos finds the copy there.
  expect(new Tiles(needs).get(picture("/p/a.jpg"))).not.toBeNull();
  expect(new Tiles({ ...needs, exists: () => false, make: null }).get(picture("/p/a.jpg"))).toBeNull();
});

test("tiles are made a few at a time, the last asked for first", async () => {
  const names = Array.from({ length: 8 }, (_, index) => `/p/${index}.jpg`);
  const { needs, ran, going, hold } = copies(Object.fromEntries(names.map((name) => [name, JPEG(1, 400, 300)])));
  hold();
  const tiles = new Tiles(needs);
  for (const name of names) tiles.get(picture(name));
  await settle();
  // The first three started as they were asked for; of the rest, the last asked comes next.
  expect(ran.map((line) => line.split("/p/")[1])).toEqual(["0.jpg", "1.jpg", "2.jpg"]);
  expect(going).toHaveLength(TILES_AT_ONCE);
  going.shift()?.();
  await settle();
  expect(ran.at(-1)).toBe("tile jpeg /p/7.jpg");
});

test("Photos takes a picture as a path or a file's address", () => {
  expect(parseArgs(["--host", "/usr/bin/host", "/home/alex/Pictures/a b.jpg"])).toEqual({ host: "/usr/bin/host", path: "/home/alex/Pictures/a b.jpg" });
  expect(parseArgs(["file:///home/alex/Pictures/a%20b.jpg"])).toEqual({ path: "/home/alex/Pictures/a b.jpg" });
  expect(parseArgs([])).toEqual({});
});

test("Photos is one of Dashi's apps on a TV only, and Files opens a picture in it there", () => {
  expect(FIRST_PARTY.find((spec) => spec.id === "dev.dashi.photos")?.only).toBe("tv");
  expect(installedSpecs(undefined, false).some((spec) => spec.id === "dev.dashi.photos")).toBe(false);
  expect(installedSpecs(undefined, true).some((spec) => spec.id === "dev.dashi.photos")).toBe(true);
  expect(showCommand("dev.dashi.photos", "/p/a.jpg", false)).toBeNull();
  expect(showCommand("dev.dashi.photos", "/p/a.jpg", true)?.exec.slice(1)).toEqual([expect.stringMatching(/apps\/photos\/main\.tsx$/), "/p/a.jpg"]);
});

test("ImageMagick makes a copy upright, flat on black and a JPEG: a screen's never enlarged, a tile's filling its tile", () => {
  const flat = ["-background", "black", "-alpha", "remove", "-alpha", "off"];
  expect(fittedJpegArgs("heic", 3840 * 2160, "/c/a.jpg")?.slice(-13)).toEqual([
    "heic:-[0]",
    "-auto-orient",
    "-resize",
    "8294400@>",
    ...flat,
    "-quality",
    "92",
    "jpeg:/c/a.jpg",
  ]);
  const tile = ["-define", "jpeg:size=1312x864", "jpeg:-[0]", "-auto-orient", "-thumbnail", "656x432^", ...flat, "-quality", "85", "jpeg:/c/t.jpg"];
  expect(tileJpegArgs("jpeg", 656, 432, "/c/t.jpg")?.slice(-tile.length)).toEqual(tile);
  // What ImageMagick must not read (an SVG) gets no copy.
  expect([fittedJpegArgs("svg", 100, "/c/a.jpg"), tileJpegArgs("svg", 1, 1, "/c/t.jpg")]).toEqual([null, null]);
});
