// Change every day (design.html WP-3, wallpaper/daily.ts): once a day, the next of Dashi's wallpapers and the photos.
import { describe, expect, test } from "bun:test";
import { type DailyChange, dailyPatch, dayOf, nextRef, startDailyWallpaper, type WallpaperChoice } from "../src/wallpaper/index.ts";

const there = () => true;
const on = (more: Partial<WallpaperChoice & { photos: string[] }> = {}) => ({ mode: "fill" as const, daily: true, changedOn: "2026-12-01", ...more });

describe("the day's wallpaper", () => {
  test("a day is the local date", () => {
    expect(dayOf(new Date(2026, 11, 2, 0, 5))).toBe("2026-12-02");
    expect(dayOf(new Date(2027, 0, 9, 23, 59))).toBe("2027-01-09");
  });

  test("the next goes round", () => {
    expect(nextRef("tidepool", ["tidepool", "cloud-ferry"])).toBe("cloud-ferry");
    expect(nextRef("cloud-ferry", ["tidepool", "cloud-ferry"])).toBe("tidepool");
    expect(nextRef("/gone.jpg", ["tidepool", "cloud-ferry"])).toBe("tidepool");
  });

  test("off, or already moved today, nothing; just turned on, today is kept", () => {
    expect(dailyPatch(on({ daily: false }), "2026-12-02", there)).toBeNull();
    expect(dailyPatch(on({ changedOn: "2026-12-02" }), "2026-12-02", there)).toBeNull();
    expect(dailyPatch(on({ changedOn: undefined }), "2026-12-02", there)).toEqual({ changedOn: "2026-12-02" });
  });

  test("a new day moves Tidepool to Cloud Ferry, Saffron Bath to the first photo, the last photo back to Tidepool", () => {
    expect(dailyPatch(on(), "2026-12-02", there)).toEqual({ kind: "picture", path: "cloud-ferry", changedOn: "2026-12-02" });
    expect(dailyPatch(on({ path: "saffron-bath", photos: ["/p/a.png", "/p/b.png"] }), "2026-12-02", there)).toEqual({
      kind: "picture",
      path: "/p/a.png",
      changedOn: "2026-12-02",
    });
    expect(dailyPatch(on({ path: "/p/b.png", photos: ["/p/a.png", "/p/b.png"] }), "2026-12-02", there)).toEqual({
      kind: "picture",
      path: undefined,
      changedOn: "2026-12-02",
    });
    // A photo that is gone is skipped; a video moves to Dashi's first.
    expect(dailyPatch(on({ path: "saffron-bath", photos: ["/p/gone.png"] }), "2026-12-02", () => false)).toEqual({
      kind: "picture",
      path: undefined,
      changedOn: "2026-12-02",
    });
    expect(dailyPatch(on({ kind: "video", video: "/v/a.mp4" }), "2026-12-02", there)).toEqual({ kind: "picture", path: undefined, changedOn: "2026-12-02" });
  });

  test("it looks at once, when the settings change, and on its timer, and moves once a day", () => {
    let saved: WallpaperChoice & { photos?: string[] } = on({ changedOn: "2026-12-01" });
    const listeners: (() => void)[] = [];
    const ticks: (() => void)[] = [];
    let now = new Date(2026, 11, 2, 8, 0);
    const patches: DailyChange[] = [];
    const stop = startDailyWallpaper(
      {
        wallpaper: () => saved,
        patch: (changes) => {
          patches.push(changes);
          saved = { ...saved, ...changes };
          for (const listener of listeners) listener();
        },
        subscribe: (listener) => {
          listeners.push(listener);
          return () => listeners.splice(listeners.indexOf(listener), 1);
        },
      },
      {
        now: () => now,
        every: (run) => {
          ticks.push(run);
          return () => ticks.splice(0);
        },
      },
      there,
    );
    expect(patches).toEqual([{ kind: "picture", path: "cloud-ferry", changedOn: "2026-12-02" }]);
    for (const tick of ticks) tick();
    expect(patches).toHaveLength(1);
    now = new Date(2026, 11, 3, 0, 10);
    for (const tick of ticks) tick();
    expect(patches.at(-1)).toEqual({ kind: "picture", path: "orchard", changedOn: "2026-12-03" });
    stop();
    expect(listeners).toHaveLength(0);
  });
});
