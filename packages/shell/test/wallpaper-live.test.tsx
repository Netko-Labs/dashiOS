import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type NativeEvent, type NativeTransport, render } from "@mirinjs/metal";
import { loadSettings } from "../src/settings/index.ts";
import { WallpaperPane } from "../src/settings-app/lib/panes/wallpaper.tsx";
import { PaneStoresContext } from "../src/settings-app/lib/setting.tsx";
import { SettingsStore } from "../src/settings-app/store.ts";
import { FlagsStore } from "../src/shared/control-center/flags.ts";
import {
  BUNDLED,
  chosenTile,
  dailyPatch,
  inUse,
  LiveWallpaperController,
  lockChoice,
  patchFor,
  type WallpaperChoice,
  WallpaperSync,
  wallpaperRequest,
  wallpaperSource,
} from "../src/wallpaper/index.ts";
import { resolveLive } from "../src/wallpaper/live/choice.ts";
import { fakeCompositor, listening } from "./support/compositor.ts";
import { settle } from "./support/time.ts";

const live: WallpaperChoice = { mode: "fit", style: "live" };

test("every Live choice uses the matching loop and keeps the preview and lock source", () => {
  for (const { id } of BUNDLED) {
    const choice = { ...live, ...patchFor(id) };
    expect(chosenTile(choice)).toBe(id);
    expect(resolveLive(choice)).toEqual({ wallpaper: { kind: "print" }, pauseOnBattery: true });
    const path = `/prints/${id}`;
    expect(wallpaperSource(lockChoice(choice), "/prints")).toEqual({ image: `${path}.still.webp` });
    expect(inUse(choice, "/prints")).toMatchObject({ file: `${path}.webm`, image: `${path}.still.webp` });
    for (const dark of [true, false]) {
      expect(wallpaperRequest(choice, dark, "/prints")).toEqual({ video: `${path}.webm`, mode: "fill" });
      expect(wallpaperRequest({ ...choice, style: "static" }, dark, "/prints")).toEqual({ path: `${path}.webp`, mode: "fill" });
    }
  }
});

test("daily changes keep Live on prints and skip animation on personal files or the default lock fallback", () => {
  const choice = { ...live, path: "orchard", follow: false, daily: true, changedOn: "2026-12-01" };
  const next = { ...choice, ...dailyPatch(choice, "2026-12-02") };
  expect(wallpaperRequest(next, false, "/p")).toEqual({ video: "/p/starfisher.webm", mode: "fill" });
  expect(wallpaperRequest(lockChoice({ ...next, lockScreen: false }), false, "/p")).toEqual({ path: "/p/tidepool.webp", mode: "fill" });
  const photo = { ...live, path: "/p/one.jpg" };
  expect(wallpaperRequest(photo, true)).toEqual({ path: "/p/one.jpg", mode: "fit", dim: 0.2 });
  expect(resolveLive(photo).wallpaper.kind).toBe("picture");
  expect(wallpaperRequest({ ...live, kind: "video", video: "/v/one.webm" }, false)).toEqual({ video: "/v/one.webm", mode: "fit" });
});

test("Wallpaper's style control writes Live across prints, reveals battery pausing and returns to Static", async () => {
  const dir = mkdtempSync(join(tmpdir(), "yuzu-"));
  const settings = new SettingsStore(join(dir, "settings.json"));
  const flags = new FlagsStore(null);
  const listeners: ((event: NativeEvent) => void)[] = [];
  const transport: NativeTransport = {
    send() {},
    onEvent(listener) {
      listeners.push(listener);
    },
    onClose() {},
    simulate() {},
    close() {},
  };
  const root = render(
    <PaneStoresContext.Provider value={{ settings, flags }}>
      <WallpaperPane settings={settings} chooser={{ choose: async () => null }} />
    </PaneStoresContext.Provider>,
    transport,
  );
  const press = async (id: string) => {
    const nodeId = root.nodeId(id);
    if (!nodeId) throw new Error(`missing ${id}`);
    for (const listener of listeners) listener({ type: "press", nodeId });
    await settle();
  };
  try {
    await settle();
    expect(root.nodeId("wallpaper-pause-battery")).toBeFalsy();
    expect(root.nodeId("wallpaper-follow")).toBeFalsy();
    await press("wallpaper-style:live");
    expect(root.nodeId("wallpaper-look")).toBeFalsy();
    expect(root.nodeId("wallpaper-follow")).toBeFalsy();
    expect(root.nodeId("wallpaper-pause-battery")).toBeTruthy();
    await press("wallpaper:firefly-station");
    const { settings: saved, problems } = loadSettings(settings.path);
    expect(problems).toEqual([]);
    expect(wallpaperRequest(saved.appearance.wallpaper, false, "/p")).toEqual({ video: "/p/firefly-station.webm", mode: "fill" });
    await press("wallpaper-style:static");
    expect(root.nodeId("wallpaper-pause-battery")).toBeFalsy();
    expect(loadSettings(settings.path).settings.appearance.wallpaper).toEqual({ path: "firefly-station", kind: "picture", mode: "fill" });
    settings.patch("wallpaper", { path: "/photos/one.jpg", follow: false });
    await settle();
    expect(root.nodeId("wallpaper-follow")).toBeTruthy();
    expect(root.nodeId("wallpaper-style:live")).toBeFalsy();
    await press("wallpaper:maple-current");
    expect(root.nodeId("wallpaper-follow")).toBeFalsy();
    expect(root.nodeId("wallpaper-look")).toBeFalsy();
  } finally {
    root.unmount();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("live prints pause on battery, blanking and lock, and resume only once visible", async () => {
  const events = listening();
  const screen = { name: "panel", frame: { x: 0, y: 0, width: 1366, height: 768 } };
  const compositor = fakeCompositor(
    async (method) => {
      if (method === "outputs") return { outputs: [screen] };
      if (method === "session") return { locked: false, waylandDisplay: "test", xwayland: "off" };
      throw new Error(method);
    },
    { on: events.on, windows: async () => [] },
  );
  const pauses: boolean[] = [];
  const sync = new WallpaperSync({
    wallpaper: async (request) => {
      if (request?.paused !== undefined) pauses.push(request.paused);
      return {};
    },
  });
  const controller = new LiveWallpaperController({ compositor, sync, battery: () => ({ state: "discharging", percent: 52 }) });
  try {
    await controller.start();
    controller.apply(live);
    expect(await controller.look()).toEqual({ panel: "battery" });
    controller.apply({ ...live, pauseOnBattery: false });
    expect(await controller.look()).toEqual({ panel: null });
    events.emit({ event: "lock", locked: true });
    expect(await controller.look()).toEqual({ panel: "locked" });
    controller.screensBlanked(true);
    events.emit({ event: "lock", locked: false });
    expect(await controller.look()).toEqual({ panel: "off" });
    controller.screensBlanked(false);
    expect(await controller.look()).toEqual({ panel: null });
    expect(pauses).toEqual([true, false, true, false]);
  } finally {
    controller.stop();
  }
});

test("a failed loop falls back to its matching still and stale failures cannot replace a newer choice", () => {
  const calls: unknown[] = [];
  const sync = new WallpaperSync({
    wallpaper: async (request) => {
      calls.push(request);
      return {};
    },
  });
  const video = wallpaperRequest(live, false);
  if (!("video" in video)) throw new Error("missing Yuzu loop");
  sync.apply(live);
  expect(sync.fallback(video.video)).toBe(true);
  sync.apply(live);
  expect(calls).toEqual([video, wallpaperRequest({ ...live, style: "static" }, false)]);
  sync.setDark(true);
  expect(calls).toHaveLength(2);
  sync.apply({ ...live, path: "maple-current" });
  expect(sync.fallback(video.video)).toBe(false);
  const photo = { ...live, kind: "video" as const, video: "/v/personal.webm" };
  sync.apply(photo);
  expect(sync.fallback(photo.video)).toBe(false);
});
