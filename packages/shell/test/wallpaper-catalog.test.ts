// Dashi's wallpapers (design.html WP-1, decisions.md D847, D960): seven full-colour Yuzu prints, a
// photo a fifth darker by night, the retired wallpapers read as Tidepool, and what Settings › Wallpaper lists (WP-3).
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { settingRow } from "../src/settings-app/registry/index.ts";
import { SettingsStore } from "../src/settings-app/store.ts";
import { FlagsStore } from "../src/shared/control-center/flags.ts";
import {
  addedFile,
  chosenTile,
  inUse,
  lockChoice,
  patchFor,
  selectedRef,
  type WallpaperChoice,
  wallpaperRequest,
  wallpaperSource,
  wallpaperStill,
  wallpaperTiles,
} from "../src/wallpaper/index.ts";

const DIR = "/usr/share/dashi/shell/wallpapers";
const choice = (more: Partial<WallpaperChoice> = {}): WallpaperChoice => ({ mode: "fill", ...more });

describe("the compositor's request", () => {
  test("Tidepool is the default, filling the screen in both appearances", () => {
    expect(wallpaperRequest(choice(), false, DIR)).toEqual({ path: `${DIR}/tidepool.webp`, mode: "fill" });
    expect(wallpaperRequest(choice({ mode: "center" }), true, DIR)).toEqual({ path: `${DIR}/tidepool.webp`, mode: "fill" });
    expect(wallpaperRequest(choice({ path: "cloud-ferry" }), true, DIR)).toEqual({ path: `${DIR}/cloud-ferry.webp`, mode: "fill" });
  });

  test("dimming preferences only affect personal photos", () => {
    for (const follow of [true, false]) {
      const print = choice({ path: "cloud-ferry", follow });
      expect(wallpaperRequest(print, true, DIR)).toEqual({ path: `${DIR}/cloud-ferry.webp`, mode: "fill" });
      expect(wallpaperRequest(print, false, DIR)).toEqual(wallpaperRequest(print, true, DIR));
    }
  });

  test("a retired wallpaper, or a name Dashi never shipped, is Tidepool; a photo stays", () => {
    for (const path of ["dusk", "midnight", "dawn", "mist", "aurora", "sunset"]) {
      expect(wallpaperRequest(choice({ path }), false, DIR)).toEqual({ path: `${DIR}/tidepool.webp`, mode: "fill" });
      expect(selectedRef({ path })).toBe("tidepool");
    }
    expect(wallpaperRequest(choice({ path: "/home/alexk/Pictures/lake.jpg", mode: "fit" }), false, DIR)).toEqual({
      path: "/home/alexk/Pictures/lake.jpg",
      mode: "fit",
    });
  });

  test("a photo dims by a fifth in Dark Mode unless dimming is disabled", () => {
    const photo = choice({ path: "/home/alexk/Pictures/lake.jpg" });
    expect(wallpaperRequest(photo, true, DIR)).toEqual({ path: "/home/alexk/Pictures/lake.jpg", mode: "fill", dim: 0.2 });
    expect(wallpaperRequest({ ...photo, follow: false }, true, DIR)).toEqual({ path: "/home/alexk/Pictures/lake.jpg", mode: "fill" });
  });

  test("a video plays; a retired live shader is a picture again", () => {
    const video = choice({ kind: "video", video: "/home/alexk/Videos/rain.mp4", path: "cloud-ferry" });
    expect(wallpaperRequest(video, true, DIR)).toEqual({ video: "/home/alexk/Videos/rain.mp4", mode: "fill" });
    // settings.ts reads `kind: "shader"` as a picture before this sees it; a bare picture choice is Tidepool.
    expect(wallpaperRequest(choice({ kind: "picture" }), false, DIR)).toEqual({ path: `${DIR}/tidepool.webp`, mode: "fill" });
  });

  test("with Show on the lock screen off, the lock shows the static Tidepool print", () => {
    const photo = choice({ path: "/home/alexk/Pictures/lake.jpg", lockScreen: false });
    expect(wallpaperRequest(lockChoice(photo), true, DIR)).toEqual({ path: `${DIR}/tidepool.webp`, mode: "fill" });
    expect(lockChoice(choice({ path: "cloud-ferry" }))).toEqual(choice({ path: "cloud-ferry" }));
  });

  test("the still a picture of the desktop shows: the print preview, the photo itself, none for a video", () => {
    expect(wallpaperStill(choice({ path: "cloud-ferry" }), DIR)).toBe(`${DIR}/cloud-ferry.still.webp`);
    expect(wallpaperStill(choice({ path: "/p/a.png" }), DIR)).toBe("/p/a.png");
    expect(wallpaperStill(choice({ kind: "video", video: "/v/a.mp4" }), DIR)).toBeNull();
  });

  test("what a small picture is read from (the lock's clock, its preview): the print preview, the photo, a video's frame", () => {
    expect(wallpaperSource(choice(), DIR)).toEqual({ image: `${DIR}/tidepool.still.webp` });
    expect(wallpaperSource(choice({ path: "cloud-ferry" }), DIR)).toEqual({ image: `${DIR}/cloud-ferry.still.webp` });
    expect(wallpaperSource(choice({ path: "/p/a.png" }), DIR)).toEqual({ image: "/p/a.png" });
    expect(wallpaperSource(choice({ kind: "video", video: "/v/a.mp4" }), DIR)).toEqual({ video: "/v/a.mp4" });
  });
});

describe("Settings › Wallpaper's tiles", () => {
  const there = () => true;

  test("Dashi's seven first, then the photos, then the videos that are still there", () => {
    const tiles = wallpaperTiles(["/p/a.png", "/p/gone.jpg"], ["/v/b.mp4"], (path) => path !== "/p/gone.jpg");
    expect(tiles.map((tile) => [tile.ref, tile.title, tile.note])).toEqual([
      ["tidepool", "Tidepool", "Default"],
      ["cloud-ferry", "Cloud Ferry", "Gondola"],
      ["orchard", "Orchard", "White-eye"],
      ["starfisher", "Starfisher", "Humpback whale"],
      ["maple-current", "Maple Current", "Autumn stream"],
      ["firefly-station", "Firefly Station", "Rice fields"],
      ["saffron-bath", "Saffron Bath", "Capybara"],
      ["/p/a.png", "a", "Photo"],
      ["video:/v/b.mp4", "b", "Video"],
    ]);
    expect(tiles[0]?.image?.endsWith("tidepool.still.webp")).toBe(true);
    expect(tiles[8]?.image).toBeNull();
  });

  test("the chosen tile, and what choosing one writes", () => {
    expect(chosenTile(choice())).toBe("tidepool");
    expect(chosenTile(choice({ path: "dusk" }))).toBe("tidepool");
    expect(chosenTile(choice({ kind: "video", video: "/v/b.mp4" }))).toBe("video:/v/b.mp4");
    expect(patchFor("tidepool")).toEqual({ kind: "picture", path: undefined });
    expect(patchFor("cloud-ferry")).toEqual({ kind: "picture", path: "cloud-ferry" });
    expect(patchFor("video:/v/b.mp4")).toEqual({ kind: "video", video: "/v/b.mp4" });
  });

  test("Add a photo… takes a photo or a video, first in its list, and chooses it", () => {
    expect(addedFile("/p/c.webp", { photos: ["/p/a.png"] }, there)).toEqual({
      patch: { photos: ["/p/c.webp", "/p/a.png"], path: "/p/c.webp", kind: "picture" },
    });
    expect(addedFile("/v/c.mov", {}, there)).toEqual({ patch: { videos: ["/v/c.mov"], video: "/v/c.mov", kind: "video" } });
    expect(addedFile("/p/c.gif", {}, there)).toHaveProperty("problem");
    expect(addedFile("/p/c.png", {}, () => false)).toEqual({ problem: "There is no such file." });
  });

  test("the hero says what is in use and what it does", () => {
    expect(inUse(choice(), DIR)).toEqual({
      image: `${DIR}/tidepool.still.webp`,
      title: "Tidepool",
      line: "Yuzu · Static",
      file: `${DIR}/tidepool.webp`,
    });
    expect(inUse(choice({ path: "cloud-ferry", style: "live" }), DIR).line).toBe("Yuzu · Live");
    expect(inUse(choice({ path: "/p/lake.jpg" }), DIR)).toMatchObject({ image: "/p/lake.jpg", title: "lake", file: "/p/lake.jpg" });
    expect(inUse(choice({ kind: "video", video: "/v/rain.mp4" }), DIR)).toMatchObject({ image: null, title: "rain" });
  });
});

test("the photo dimming control writes only the photo preference", () => {
  const dir = mkdtempSync(join(tmpdir(), "dashi-wallpaper-follow-"));
  try {
    const settings = new SettingsStore(join(dir, "settings.json"));
    const flags = new FlagsStore(null);
    flags.set({ dark: true });
    const follow = settingRow("wallpaper/follow").value;
    follow?.set({ settings, flags }, false);
    expect(settings.getSnapshot().data.wallpaper).toEqual({ follow: false });
    expect(follow?.get({ settings, flags })).toBe(false);
    follow?.set({ settings, flags }, true);
    expect(settings.getSnapshot().data.wallpaper).toEqual({});
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
