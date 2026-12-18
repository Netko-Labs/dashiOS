/** Apps' windows on a TV (D1708): each fills the main screen, dialogs stay in the middle, and the last one to go leaves the home. */

import { expect, test } from "bun:test";
import type { CompositorEvent } from "../src/compositor/index.ts";
import { shellEntry } from "../src/session/lib/shell-entry.ts";
import { TV_FILE } from "../src/shared/machine/television.ts";
import { startTvKeys, TV_KEYMAP } from "../src/television/lib/keys.ts";
import { tvScaleFor } from "../src/television/lib/scale.ts";
import { mainScreen, TvWindows, type WindowsHost } from "../src/television/lib/windows.ts";
import { settle } from "./support/time.ts";

const SCREEN = { x: 100, y: 0, width: 1280, height: 720 };
const window = (id: number, more: object = {}) => ({ id, appId: "film", title: "", state: "normal", width: 640, height: 400, ...more });

function tv(windows: object[] = []) {
  const said: unknown[] = [];
  const live = { windows };
  let hear: (event: CompositorEvent) => void = () => {};
  const host = {
    outputs: async () => [
      { name: "DP-1", primary: false, frame: { x: 0, y: 0, width: 100, height: 100 } },
      { name: "HDMI-A-1", primary: true, frame: SCREEN },
    ],
    windows: async () => live.windows,
    place: async (at: object) => void said.push(["place", at]),
    frame: async (to: object) => void said.push(["frame", to]),
    close: async ({ window }: { window: number }) => void said.push(["close", window]),
    on: (listener: typeof hear) => {
      hear = listener;
      return () => {};
    },
  };
  const tvWindows = new TvWindows(host as unknown as WindowsHost, { opened: ({ id }) => said.push(["opened", id]), left: ({ id }) => said.push(["left", id]) });
  const event = async (what: object): Promise<void> => {
    hear(what as CompositorEvent);
    await settle();
  };
  return { tvWindows, live, said, event };
}

test("an app's window fills the main screen, its bars kept", async () => {
  const { said, event } = tv();
  await event({ event: "window-placing", window: window(4) });
  expect(said).toEqual([
    ["place", { window: 4, x: 100, y: 0 }],
    ["frame", { window: 4, ...SCREEN, maximized: true }],
  ]);
});

test("a dialog keeps its size, in the middle; one taller than the screen starts at its top", async () => {
  const { said, event } = tv();
  await event({ event: "window-placing", window: window(5, { parent: 4 }) });
  await event({ event: "window-placing", window: window(6, { parent: 4, height: 900 }) });
  expect(said).toEqual([
    ["place", { window: 5, x: 420, y: 160 }],
    ["place", { window: 6, x: 420, y: 0 }],
  ]);
});

test("a window the portal places is left to it", async () => {
  const { tvWindows, said, event } = tv();
  tvWindows.claim = () => true;
  await event({ event: "window-placing", window: window(4) });
  expect(said).toEqual([]);
});

test("the home is told when an app's last window goes, not before and not for a dialog", async () => {
  const { live, said, event } = tv([window(1), window(2), window(3, { parent: 1 })]);
  await event({ event: "window-opened", window: window(3, { parent: 1 }) });
  live.windows = [window(1), window(2)];
  await event({ event: "window-closed", id: 3 });
  live.windows = [window(2)];
  await event({ event: "window-closed", id: 1 });
  expect(said).toEqual([]);
  live.windows = [];
  await event({ event: "window-closed", id: 2 });
  expect(said).toEqual([["left", 2]]);
});

test("an app that minimizes itself leaves the home too: nothing else would bring it back", async () => {
  const { live, said, event } = tv([window(1)]);
  await event({ event: "window-opened", window: window(1) });
  live.windows = [window(1, { state: "minimized" })];
  await event({ event: "window-state", window: 1, state: "minimized" });
  expect(said).toEqual([
    ["opened", 1],
    ["left", 1],
  ]);
});

test("a window brought back from where it was put away is read again: it is the one in front", async () => {
  const { tvWindows, live, said, event } = tv([window(1)]);
  await event({ event: "window-opened", window: window(1) });
  live.windows = [window(1, { state: "minimized" })];
  await event({ event: "window-state", window: 1, state: "minimized" });
  expect(tvWindows.getSnapshot().map((each) => each.state)).toEqual(["minimized"]);
  live.windows = [window(1)];
  await event({ event: "window-state", window: 1, state: "normal" });
  expect(tvWindows.getSnapshot().map((each) => each.state)).toEqual(["normal"]);
  expect(said).toEqual([
    ["opened", 1],
    ["left", 1],
  ]);
});

test("windows fill a screen that changed size, but for a film that is full screen", async () => {
  const { said, event } = tv([window(1), window(2, { fullscreen: true })]);
  await event({ event: "outputs-changed" });
  expect(said).toEqual([["frame", { window: 1, ...SCREEN, maximized: true }]]);
});

test("without a screen of its own choosing the TV is the first that is on", () => {
  const outputs = [
    { name: "a", frame: null },
    { name: "b", frame: SCREEN },
  ] as unknown as Parameters<typeof mainScreen>[0];
  expect(mainScreen(outputs)?.name).toBe("b");
  expect(mainScreen([])).toBeNull();
});

test("the TV's keymap has the remote's buttons, and none of the desktop's places", () => {
  const binds = TV_KEYMAP.rules.flatMap((rule) => rule.bind ?? []);
  expect(binds).toEqual(expect.arrayContaining(["tv-home", "tv-screen-off", "volume-up", "lock-screen"]));
  expect(binds.filter((bind) => /space|launcher|switch|dock|tile|mission/.test(bind))).toEqual([]);
});

test("a key acts once, and none does under the lock", async () => {
  const said: string[] = [];
  let locked = false;
  let hear: (event: CompositorEvent) => void = () => {};
  const act = (name: string) => () => void said.push(name);
  startTvKeys(
    {
      keymap: async () => {},
      on: (listener: typeof hear) => {
        hear = listener;
        return () => {};
      },
    } as unknown as Parameters<typeof startTvKeys>[0],
    {
      home: act("home"),
      screenOff: act("off"),
      lock: act("lock"),
      powerKey: act("power"),
      hardware: async (name) => said.push(name) > 0,
      isLocked: () => locked,
    },
  );
  const press = (event: object): void => hear(event as CompositorEvent);
  press({ event: "binding", name: "tv-home" });
  press({ event: "super", phase: "tap" });
  press({ event: "binding", name: "tv-screen-off" });
  press({ event: "binding", name: "volume-up" });
  locked = true;
  press({ event: "binding", name: "tv-home" });
  expect(said).toEqual(["home", "home", "off", "volume-up"]);
});

test("a TV is about 720 points tall, unless a scale was chosen for it", () => {
  type Args = Parameters<ReturnType<typeof tvScaleFor>>;
  const monitor = {} as Args[0];
  const at = (width: number, height: number, saved?: number): number => tvScaleFor(() => saved)(monitor, { width, height } as Args[1], 0 as Args[2]);
  expect([at(1280, 720), at(1920, 1080), at(2560, 1440), at(3840, 2160)]).toEqual([1, 1.5, 2, 3]);
  expect(at(3840, 2160, 2)).toBe(2);
});

test("the dashi-tv package's file makes the session a TV's; DASHI_TV says otherwise", () => {
  const tvInstalled = (path: string): boolean => path === TV_FILE;
  expect(shellEntry({}, () => false)).toBe("src/main.tsx");
  expect(shellEntry({}, tvInstalled)).toBe("src/television/main.tsx");
  expect(shellEntry({ DASHI_TV: "0" }, tvInstalled)).toBe("src/main.tsx");
  expect(shellEntry({ DASHI_TV: "1" }, () => false)).toBe("src/television/main.tsx");
});
