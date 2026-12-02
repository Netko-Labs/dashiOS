// Dashi's wallpapers (design.html WP-1, decisions.md D847, D960): Mochi and Riso in the look Appearance is in, a
// photo a fifth darker by night, the retired wallpapers read as Mochi, and what Settings › Wallpaper lists (WP-3).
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
  test("Mochi is the default, in the look Appearance is in, filling the screen", () => {
    expect(wallpaperRequest(choice(), false, DIR)).toEqual({ path: `${DIR}/mochi-light.webp`, mode: "fill" });
    expect(wallpaperRequest(choice({ mode: "center" }), true, DIR)).toEqual({ path: `${DIR}/mochi-dark.webp`, mode: "fill" });
    expect(wallpaperRequest(choice({ path: "riso" }), true, DIR)).toEqual({ path: `${DIR}/riso-dark.webp`, mode: "fill" });
  });

  test("with Follow Light and Dark off, Dashi's keeps its look", () => {
    expect(wallpaperRequest(choice({ path: "riso", follow: false }), true, DIR)).toEqual({ path: `${DIR}/riso-light.webp`, mode: "fill" });
    expect(wallpaperRequest(choice({ follow: false, look: "dark" }), false, DIR)).toEqual({ path: `${DIR}/mochi-dark.webp`, mode: "fill" });
  });

  test("a retired wallpaper, or a name Dashi never shipped, is Mochi; a photo stays", () => {
    for (const path of ["dusk", "midnight", "dawn", "mist", "aurora", "sunset"]) {
      expect(wallpaperRequest(choice({ path }), false, DIR)).toEqual({ path: `${DIR}/mochi-light.webp`, mode: "fill" });
      expect(selectedRef({ path })).toBe("mochi");
    }
    expect(wallpaperRequest(choice({ path: "/home/alexk/Pictures/lake.jpg", mode: "fit" }), false, DIR)).toEqual({
      path: "/home/alexk/Pictures/lake.jpg",
      mode: "fit",
    });
  });

  test("a photo is a fifth darker by night, unless it doesn't follow Light and Dark", () => {
    const photo = choice({ path: "/home/alexk/Pictures/lake.jpg" });
    expect(wallpaperRequest(photo, true, DIR)).toEqual({ path: "/home/alexk/Pictures/lake.jpg", mode: "fill", dim: 0.2 });
    expect(wallpaperRequest({ ...photo, follow: false }, true, DIR)).toEqual({ path: "/home/alexk/Pictures/lake.jpg", mode: "fill" });
  });

  test("a video plays; a retired live shader is a picture again", () => {
    const video = choice({ kind: "video", video: "/home/alexk/Videos/rain.mp4", path: "riso" });
    expect(wallpaperRequest(video, true, DIR)).toEqual({ video: "/home/alexk/Videos/rain.mp4", mode: "fill" });
    // settings.ts reads `kind: "shader"` as a picture before this sees it; a bare picture choice is Mochi.
    expect(wallpaperRequest(choice({ kind: "picture" }), false, DIR)).toEqual({ path: `${DIR}/mochi-light.webp`, mode: "fill" });
  });

  test("with Show on the lock screen off, the lock shows Mochi in the same look", () => {
    const photo = choice({ path: "/home/alexk/Pictures/lake.jpg", lockScreen: false });
    expect(wallpaperRequest(lockChoice(photo), true, DIR)).toEqual({ path: `${DIR}/mochi-dark.webp`, mode: "fill" });
    expect(lockChoice(choice({ path: "riso" }))).toEqual(choice({ path: "riso" }));
  });

  test("the still a picture of the desktop shows: Dashi's look, the photo itself, none for a video", () => {
    expect(wallpaperStill(choice({ path: "riso" }), true, DIR)).toBe(`${DIR}/riso-dark.still.webp`);
    expect(wallpaperStill(choice({ path: "/p/a.png" }), true, DIR)).toBe("/p/a.png");
    expect(wallpaperStill(choice({ kind: "video", video: "/v/a.mp4" }), true, DIR)).toBeNull();
  });

  test("what a small picture is read from (the lock's clock, its preview): the look's still, the photo, a video's frame", () => {
    expect(wallpaperSource(choice(), false, DIR)).toEqual({ image: `${DIR}/mochi-light.still.webp` });
    expect(wallpaperSource(choice({ path: "riso" }), true, DIR)).toEqual({ image: `${DIR}/riso-dark.still.webp` });
    expect(wallpaperSource(choice({ path: "/p/a.png" }), true, DIR)).toEqual({ image: "/p/a.png" });
    expect(wallpaperSource(choice({ kind: "video", video: "/v/a.mp4" }), true, DIR)).toEqual({ video: "/v/a.mp4" });
  });
});

describe("Settings › Wallpaper's tiles", () => {
  const there = () => true;

  test("Dashi's two first, then the photos, then the videos that are still there", () => {
    const tiles = wallpaperTiles(["/p/a.png", "/p/gone.jpg"], ["/v/b.mp4"], (path) => path !== "/p/gone.jpg");
    expect(tiles.map((tile) => [tile.ref, tile.title, tile.note])).toEqual([
      ["mochi", "Mochi", "Default"],
      ["riso", "Riso", "Light and Dark"],
      ["/p/a.png", "a", "Photo"],
      ["video:/v/b.mp4", "b", "Video"],
    ]);
    expect(tiles[0]?.image?.endsWith("mochi.tile.webp")).toBe(true);
    expect(tiles[3]?.image).toBeNull();
  });

  test("the chosen tile, and what choosing one writes", () => {
    expect(chosenTile(choice())).toBe("mochi");
    expect(chosenTile(choice({ path: "dusk" }))).toBe("mochi");
    expect(chosenTile(choice({ kind: "video", video: "/v/b.mp4" }))).toBe("video:/v/b.mp4");
    expect(patchFor("mochi")).toEqual({ kind: "picture", path: undefined });
    expect(patchFor("riso")).toEqual({ kind: "picture", path: "riso" });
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
    expect(inUse(choice(), true, DIR)).toEqual({
      image: `${DIR}/mochi-dark.still.webp`,
      title: "Mochi",
      line: "Dashi’s own · its Light and Dark looks follow Appearance",
      file: `${DIR}/mochi-dark.webp`,
    });
    expect(inUse(choice({ path: "riso", follow: false, look: "dark" }), false, DIR).line).toBe("Dashi’s own · its Dark look, by day and by night");
    expect(inUse(choice({ path: "/p/lake.jpg" }), false, DIR)).toMatchObject({ image: "/p/lake.jpg", title: "lake", file: "/p/lake.jpg" });
    expect(inUse(choice({ kind: "video", video: "/v/rain.mp4" }), false, DIR)).toMatchObject({ image: null, title: "rain" });
  });
});

describe("Follow Light and Dark", () => {
  test("turned off it keeps the look showing now; turned on, the kept look goes", () => {
    const dir = mkdtempSync(join(tmpdir(), "dashi-wallpaper-follow-"));
    const settings = new SettingsStore(join(dir, "settings.json"));
    const flags = new FlagsStore(null);
    flags.set({ dark: true });
    const follow = settingRow("wallpaper/follow").value;
    follow?.set({ settings, flags }, false);
    expect(settings.getSnapshot().data.wallpaper).toMatchObject({ follow: false, look: "dark" });
    expect(follow?.get({ settings, flags })).toBe(false);
    follow?.set({ settings, flags }, true);
    expect(settings.getSnapshot().data.wallpaper.follow).toBeUndefined();
    expect(settings.getSnapshot().data.wallpaper.look).toBeUndefined();
    rmSync(dir, { recursive: true, force: true });
  });
});
