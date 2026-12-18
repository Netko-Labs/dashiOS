// The wallpaper the compositor draws follows the settings, Dark Mode and the lock (wallpaper/sync.ts), and is sent
// only when what it would ask for changes.
import { expect, test } from "bun:test";
import { WallpaperSync } from "../src/wallpaper/index.ts";

function sync() {
  const sent: unknown[] = [];
  const wallpaper = new WallpaperSync({
    wallpaper: async (request) => {
      sent.push(request);
      return {};
    },
  });
  return { wallpaper, sent };
}

/** A request for one of Dashi's own, wherever the checkout is. */
const file = (name: string) => expect.stringMatching(new RegExp(`/wallpapers/${name.replace(".", "\\.")}$`));

test("Dark Mode changes the look; the same choice again sends nothing", () => {
  const { wallpaper, sent } = sync();
  wallpaper.setDark(false);
  expect(sent).toEqual([]);
  wallpaper.apply({ mode: "fill" });
  wallpaper.apply({ mode: "fill" });
  wallpaper.setDark(true);
  wallpaper.setDark(true);
  expect(sent).toEqual([
    { path: file("tidepool-light.webp"), mode: "fill" },
    { path: file("tidepool-dark.webp"), mode: "fill" },
  ]);
});

test("a photo dims by night and comes back by day", () => {
  const { wallpaper, sent } = sync();
  wallpaper.apply({ mode: "fill", path: "/home/alexk/Pictures/lake.jpg" });
  wallpaper.setDark(true);
  wallpaper.setDark(false);
  expect(sent).toEqual([
    { path: "/home/alexk/Pictures/lake.jpg", mode: "fill" },
    { path: "/home/alexk/Pictures/lake.jpg", mode: "fill", dim: 0.2 },
    { path: "/home/alexk/Pictures/lake.jpg", mode: "fill" },
  ]);
});

test("locked, with Show on the lock screen off, the compositor draws Tidepool; unlocked, the photo again", () => {
  const { wallpaper, sent } = sync();
  wallpaper.apply({ mode: "fill", path: "/home/alexk/Pictures/lake.jpg", lockScreen: false });
  wallpaper.setLocked(true);
  wallpaper.setLocked(false);
  expect(sent).toEqual([
    { path: "/home/alexk/Pictures/lake.jpg", mode: "fill" },
    { path: file("tidepool-light.webp"), mode: "fill" },
    { path: "/home/alexk/Pictures/lake.jpg", mode: "fill" },
  ]);
  // On the lock screen (the default), locking changes nothing.
  const quiet = sync();
  quiet.wallpaper.apply({ mode: "fill", path: "cloud-ferry" });
  quiet.wallpaper.setLocked(true);
  expect(quiet.sent).toHaveLength(1);
});
