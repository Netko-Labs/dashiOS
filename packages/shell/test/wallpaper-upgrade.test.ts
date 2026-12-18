// The upgrade from 0.9 (decisions.md D847, D960): a person on a retired wallpaper (Dusk, Midnight, Dawn, Mist, a live
// shader) is on Tidepool, quietly, with nothing in the log; a person's own photo or video stays; the new rows are read.
import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadSettings } from "../src/settings/index.ts";
import { wallpaperRequest } from "../src/wallpaper/index.ts";

const dir = mkdtempSync(join(tmpdir(), "dashi-wallpaper-upgrade-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function load(wallpaper: Record<string, unknown>) {
  const path = join(dir, `${Object.keys(wallpaper).join("-")}-${Math.random().toString(36).slice(2)}.json`);
  writeFileSync(path, JSON.stringify({ appearance: { wallpaper } }));
  return loadSettings(path);
}

test("a retired wallpaper, or a live shader, is Tidepool in the look Appearance is in", () => {
  for (const wallpaper of [
    { path: "dusk", mode: "fill" },
    { path: "mochi" },
    { path: "riso" },
    { path: "midnight" },
    { path: "mist", mode: "center" },
    { kind: "shader", shader: "tide", fps: 30, path: "dawn" },
    { kind: "shader", shader: "aurora", fps: 60 },
  ]) {
    const { settings, problems } = load(wallpaper);
    expect(problems).toEqual([]);
    expect(wallpaperRequest(settings.appearance.wallpaper, true)).toEqual({ path: expect.stringMatching(/\/tidepool-dark\.webp$/), mode: "fill" });
  }
});

test("a person's photo and video stay; the rows Settings › Wallpaper writes are read", () => {
  const photo = load({ path: "/home/alexk/Pictures/lake.jpg", kind: "shader", shader: "drift", mode: "fit" });
  expect(photo.problems).toEqual([]);
  expect(wallpaperRequest(photo.settings.appearance.wallpaper, false)).toEqual({ path: "/home/alexk/Pictures/lake.jpg", mode: "fit" });
  const video = load({ kind: "video", video: "/home/alexk/Videos/rain.mp4", pauseOnBattery: false });
  expect(wallpaperRequest(video.settings.appearance.wallpaper, false)).toEqual({ video: "/home/alexk/Videos/rain.mp4", mode: "fill" });
  const rows = load({ path: "cloud-ferry", follow: false, look: "dark", lockScreen: false, daily: true, changedOn: "2026-12-02" });
  expect(rows.problems).toEqual([]);
  expect(rows.settings.appearance.wallpaper).toMatchObject({
    path: "cloud-ferry",
    follow: false,
    look: "dark",
    lockScreen: false,
    daily: true,
    changedOn: "2026-12-02",
  });
  expect(load({ look: "dusk", changedOn: "yesterday" }).problems).toHaveLength(2);
});
