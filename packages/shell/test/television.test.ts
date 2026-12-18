/** The TV's shell (D1708): the home is the base, an app covers it, and what the remote's touch is for follows. */

import { afterEach, expect, test } from "bun:test";
import type { Home } from "@dashi/home";
import type { NativeHostOptions } from "@mirinjs/metal";
import { createElement, type ReactElement } from "react";
import type { Entry } from "../src/shared/app-entries/index.ts";
import { appsForTv } from "../src/television/lib/apps.ts";
import { greetingAt } from "../src/television/lib/greeting.ts";
import { TvMotion } from "../src/television/lib/motion.ts";
import type { TelevisionScreenProps } from "../src/television/lib/screen.tsx";
import { OPENING_MS, Television, type TelevisionNeeds } from "../src/television/lib/television.tsx";
import { fakeClockEachTest, settle } from "./support/time.ts";

const clock = fakeClockEachTest();
const entry = (id: string, more: Partial<Entry> = {}): Entry => ({ id, name: id, icon: "", keywords: [], ...more });
const FRAME = { x: 0, y: 0, width: 1280, height: 720 };
const HOUSE: Home = { subscribe: () => () => {}, get: () => ({ online: true, tiles: [] }), act: () => {}, stop: () => {} };

let running: Television | null = null;
afterEach(() => running?.close());

function television(windows: { id: number; appId: string; state: string }[] = [], locked = false) {
  const opened: { options: NativeHostOptions; props: TelevisionScreenProps; die: () => void }[] = [];
  const said: string[] = [];
  const motion: string[] = [];
  let lock: (locked: boolean) => void = () => {};
  const none = { subscribe: () => () => {}, getSnapshot: () => [] };
  // The windows as the compositor lists them, front first; `shown` is what was last read of them.
  const live = { windows };
  let shown: typeof windows = [];
  const hearing = new Set<() => void>();
  const read = async (): Promise<typeof windows> => {
    shown = live.windows;
    for (const listener of hearing) listener();
    return shown;
  };
  const needs = {
    compositor: {
      outputs: async () => [{ name: "HDMI-A-1", primary: true, frame: FRAME }],
      session: async () => ({ locked }),
      cursorShown: async ({ shown }: { shown: boolean }) => void said.push(shown ? "arrow" : "no arrow"),
      focus: async ({ window }: { window: number }) => void said.push(`focus ${window}`),
    },
    windows: {
      subscribe: (listener: () => void) => {
        hearing.add(listener);
        return () => hearing.delete(listener);
      },
      getSnapshot: () => shown,
      read,
      closeAll: async (ids: number[]) => void said.push(`close ${ids}`),
    },
    home: HOUSE,
    touch: { ask: (use: string) => void said.push(use), close: () => {} },
    settings: { ...none, step: () => {}, refresh: async () => {} },
    media: { subscribe: () => () => {}, getSnapshot: () => null, command: async () => {} },
    apps: () => [entry("files"), entry("film")],
    installedApp: (id: string) => entry(id),
    launch: ({ id }: Entry) => void said.push(`launch ${id}`),
    motion: { cover: (covered: boolean) => void motion.push(covered ? "still" : "moves") },
    onLocked: (listener: (locked: boolean) => void) => {
      lock = listener;
      return () => {};
    },
    open: (options: NativeHostOptions, element: ReactElement, onClosed?: () => void) => {
      opened.push({ options, props: element.props as TelevisionScreenProps, die: () => onClosed?.() });
      return { close: () => void said.push("closed") };
    },
  };
  running = new Television(needs as unknown as TelevisionNeeds);
  /** The windows changed, and the shell read them again (windows.ts). */
  const put = (now: typeof windows): Promise<typeof windows> => {
    live.windows = now;
    return read();
  };
  return { tv: running, opened, said, motion, put, setLocked: (on: boolean) => lock(on) };
}

test("at sign-in it covers the whole screen, and the remote's touch steps its ring", async () => {
  const { tv, opened, said } = television();
  await tv.begin();
  await settle();
  expect(opened[0]?.options.surface).toMatchObject({ layer: "overlay", exclusiveZone: -1, keyboard: "exclusive", output: "HDMI-A-1" });
  expect(opened[0]?.props.size).toEqual({ width: 1280, height: 720 });
  expect(said).toEqual(["steps", "no arrow"]);
});

test("a shell that restarted under an app doesn't cover it", async () => {
  const { tv, opened } = television([{ id: 1, appId: "film", state: "normal" }]);
  await tv.begin();
  await settle();
  expect(opened).toEqual([]);
});

test("the TV button opens it once, and calls it back from its rest", async () => {
  const { tv, opened } = television();
  tv.show();
  tv.show();
  await settle();
  expect(opened.length).toBe(1);
  expect(opened[0]?.props.signals.getSnapshot()).toEqual({ called: 1, opening: null });
});

test("an app that has a window comes forward, and touch is a pointer again", async () => {
  const { tv, opened, said } = television([{ id: 7, appId: "film", state: "normal" }]);
  tv.show();
  await settle();
  opened[0]?.props.onApp(entry("film"));
  await settle();
  expect(said).toEqual(["steps", "no arrow", "pointer", "arrow", "closed", "focus 7"]);
});

test("one of Dashi's apps for a TV keeps the ring: no pointer over it, and the wallpaper rests all the same", async () => {
  const { tv, opened, said, motion } = television([{ id: 5, appId: "dev.dashi.files", state: "normal" }]);
  tv.show();
  await settle();
  opened[0]?.props.onApp(entry("dev.dashi.files"));
  await settle();
  expect(said).toEqual(["steps", "no arrow", "closed", "focus 5"]);
  expect(motion).toEqual(["moves", "still"]);
});

test("the pointer goes by the app in front, as its windows come and go", async () => {
  const files = { id: 5, appId: "dev.dashi.files", state: "normal" };
  const { tv, said, put } = television([files]);
  await tv.begin();
  expect(said).toEqual(["steps", "no arrow"]);
  // It opened a picture: another app's window is in front.
  await put([{ id: 6, appId: "viewer", state: "normal" }, files]);
  expect(said.slice(2)).toEqual(["pointer", "arrow"]);
  await put([files]);
  expect(said.slice(4)).toEqual(["steps", "no arrow"]);
  // Put away, it is no longer in front of the one behind it.
  await put([
    { id: 6, appId: "viewer", state: "normal" },
    { ...files, state: "minimized" },
  ]);
  expect(said.slice(6)).toEqual(["pointer", "arrow"]);
});

test("the home stays until the app it starts has a window", async () => {
  const { tv, opened, said } = television();
  tv.show();
  await settle();
  opened[0]?.props.onApp(entry("film"));
  await settle();
  expect(said).toEqual(["steps", "no arrow", "launch film"]);
  expect(opened[0]?.props.signals.getSnapshot().opening).toBe("film");
  tv.opened({ id: 9 });
  expect(said).toEqual(["steps", "no arrow", "launch film", "pointer", "arrow", "closed", "focus 9"]);
});

test("a window nobody is waiting for opens behind the home", async () => {
  const { tv, opened, said } = television();
  tv.show();
  await settle();
  tv.opened({ id: 3 });
  opened[0]?.props.onApp(entry("film"));
  await settle();
  await clock.advance(OPENING_MS);
  tv.opened({ id: 9 });
  expect(said).toEqual(["steps", "no arrow", "launch film"]);
});

test("closing an app closes its windows", async () => {
  const { tv, opened, said } = television([
    { id: 7, appId: "film", state: "normal" },
    { id: 8, appId: "files", state: "normal" },
  ]);
  tv.show();
  await settle();
  opened[0]?.props.onCloseApp(entry("film"));
  await settle();
  expect(said).toEqual(["steps", "no arrow", "close 7"]);
});

test("the wallpaper moves on the home and under the lock, and stands still under an app", async () => {
  const { tv, opened, motion, setLocked } = television([{ id: 7, appId: "film", state: "normal" }]);
  tv.show();
  await settle();
  opened[0]?.props.onApp(entry("film"));
  await settle();
  setLocked(true);
  setLocked(false);
  expect(motion).toEqual(["moves", "still", "moves", "still"]);
});

test("a dark screen stops the wallpaper whatever shows, and a lit one lets it go on", () => {
  const paused: boolean[] = [];
  const motion = new TvMotion({ pause: (on) => void paused.push(on) });
  motion.cover(false);
  motion.darken(true);
  motion.cover(true);
  motion.darken(false);
  motion.cover(false);
  expect(paused).toEqual([false, true, true, true, false]);
});

test("the lock takes it down, and it is there again after", async () => {
  const { tv, opened, said, setLocked } = television();
  tv.show();
  await settle();
  setLocked(true);
  tv.show();
  await settle();
  expect(opened.length).toBe(1);
  setLocked(false);
  await settle();
  expect(opened.length).toBe(2);
  // It steps all the while: the lock is worked with the same ring.
  expect(said).toEqual(["steps", "no arrow", "closed"]);
});

test("a prompt over an app is worked with the ring, and the app gets its pointer back", async () => {
  const { tv, opened, said } = television([{ id: 1, appId: "film", state: "normal" }]);
  await tv.begin();
  expect(said).toEqual(["pointer", "arrow"]);
  let gone = 0;
  tv.ask({} as NativeHostOptions, createElement("asked"), () => gone++);
  expect(said).toEqual(["pointer", "arrow", "steps", "no arrow"]);
  opened[0]?.die();
  expect([gone, said.slice(4)]).toEqual([1, ["pointer", "arrow"]]);
});

test("a shell that starts under the lock waits for it", async () => {
  const { tv, opened, said, setLocked } = television([], true);
  await tv.begin();
  await settle();
  expect([opened.length, said]).toEqual([0, ["steps", "no arrow"]]);
  setLocked(false);
  await settle();
  expect(opened.length).toBe(1);
});

test("a home whose host dies can be opened again", async () => {
  const { tv, opened } = television();
  tv.show();
  await settle();
  opened[0]?.die();
  tv.show();
  await settle();
  expect(opened.length).toBe(2);
});

test("the apps opened most come first, then the rest by name; panes, terminal programs and the desktop's tools aren't listed", () => {
  const entries = [
    entry("notes"),
    entry("htop", { terminal: true }),
    entry("pane", { glyph: "<svg/>" }),
    entry("dev.dashi.settings"),
    entry("files"),
    entry("film"),
  ];
  expect(appsForTv(entries, (id) => (id === "film" ? 2 : 0)).map((each) => each.id)).toEqual(["film", "files", "notes"]);
});

test("the greeting goes by the clock", () => {
  expect([greetingAt(7, "Alex Kim"), greetingAt(13, "Alex"), greetingAt(23, "")]).toEqual(["Good morning, Alex", "Good afternoon, Alex", "Good evening"]);
});
