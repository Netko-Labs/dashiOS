/** The TV's home worked with a remote's keys alone (D1708). */

import { beforeEach, expect, test } from "bun:test";
import { render, View } from "@mirinjs/metal";
import { useState } from "react";
import { TvHome, type TvHomeProps, type TvSettingsSection, type TvTile } from "../src/tv/index.ts";
import { HOME_IDLE_MS, homeRows, homeStart } from "../src/tv/lib/home-control.ts";
import { homeAwake, homeStep } from "../src/tv/lib/home-scenes.ts";
import { fakeHost } from "./host.ts";
import { windowKey } from "./support/controls-view.ts";
import { fakeClockEachTest, settle } from "./support/time.ts";

const clock = fakeClockEachTest();

const tile = (id: number, acts: boolean): TvTile => ({ id: `${id}`, kind: acts ? "light" : "door", name: `Tile ${id}`, words: "On", on: true, acts });
const TILES = [tile(0, true), tile(1, false), tile(2, true), tile(3, true), tile(4, false), tile(5, true)];
const app = (id: string) => ({ id, name: id, running: false, icon: () => <View /> });
const APPS = Array.from({ length: 12 }, (_, index) => app(`app${index}`));
const LINES = Array.from({ length: 12 }, (_, index) => ({ id: `set${index}`, name: `Set ${index}`, words: "On", acts: index !== 1 }));
const section = (id: string, lines: TvSettingsSection["lines"]): TvSettingsSection => ({ id, title: id, glyph: "<svg/>", colour: "blue", lines });
const SETTINGS = [
  section("first", LINES),
  section("empty", []),
  section("last", [{ id: "zone", name: "Time zone", words: "Bogotá", acts: true, opens: true }]),
];
const FILM = { title: "Film", by: "Player", playing: true };

let seen: string[] = [];
beforeEach(() => {
  seen = [];
});

function remote(more: Partial<TvHomeProps> = {}) {
  const host = fakeHost();
  let setCalled: (count: number) => void = () => {};
  function Home() {
    const [called, put] = useState(0);
    setCalled = put;
    return (
      <TvHome
        size={{ width: 1920, height: 1080 }}
        textSize={1.15}
        called={called}
        day="Thursday, December 17"
        time="9:41"
        display={false}
        person={{ name: "Alex Kim" }}
        greeting="Good evening, Alex"
        home={{ tiles: TILES, onAct: (id) => seen.push(`tile ${id}`) }}
        playing={null}
        onPlayer={(act) => seen.push(act)}
        apps={APPS}
        onApp={(id) => seen.push(id)}
        onCloseApp={(id) => seen.push(`close ${id}`)}
        settings={SETTINGS}
        onSetting={(id, step) => seen.push(`${id} ${step}`)}
        onPower={(what) => seen.push(what)}
        {...more}
      />
    );
  }
  const root = render(<Home />, host.transport);
  const press = async (...keys: string[]): Promise<void> => {
    await settle();
    for (const key of keys) host.emit(windowKey(root.nodeId("tv-home-screen") ?? "", key) as Parameters<typeof host.emit>[0]);
    await settle();
  };
  const shows = (testID: string): boolean => root.nodeId(testID) !== undefined;
  return { root, press, shows, call: (count: number) => setCalled(count) };
}

test("the lights in both rows are worked, and what only tells is passed by", async () => {
  const { root, press } = remote();
  await press("enter", "right", "enter", "down", "enter", "right", "enter");
  expect(seen).toEqual(["tile 0", "tile 2", "tile 5", "tile 5"]);
  root.unmount();
});

test("what was playing has the ring first, on Play", async () => {
  const { root, press } = remote({ playing: FILM });
  await press("enter", "right", "enter", "left", "left", "enter");
  expect(seen).toEqual(["playPause", "next", "previous"]);
  root.unmount();
});

test("every app can be reached, those past the edge too", async () => {
  const { root, press, shows } = remote({ home: { tiles: [], onAct: () => {} } });
  await settle();
  expect([shows("tv-no-home"), shows("tv-app-app11")]).toEqual([true, false]);
  await press(...Array.from({ length: 20 }, () => "right"), "enter");
  expect([seen, shows("tv-app-app11"), shows("tv-app-app0")]).toEqual([["app11"], true, false]);
  root.unmount();
});

test("Back leaves the picture and the clock; the key that returns does nothing else", async () => {
  const { root, press, shows, call } = remote();
  await press("escape");
  expect([shows("tv-rest"), shows("tv-board")]).toEqual([true, false]);
  await press("enter");
  expect([shows("tv-board"), seen]).toEqual([true, []]);
  await press("escape");
  call(1);
  await settle();
  expect(shows("tv-board")).toBe(true);
  root.unmount();
});

test("left alone it goes to rest", async () => {
  const { root, press, shows } = remote();
  await press("right");
  clock.advance(HOME_IDLE_MS);
  await settle();
  expect(shows("tv-rest")).toBe(true);
  root.unmount();
});

test("Restart and Shut Down wait for a second press", async () => {
  const { root, press } = remote({ home: { tiles: [], onAct: () => {} } });
  await press("down", "right", "right", "enter");
  expect(seen).toEqual([]);
  await press("enter");
  expect(seen).toEqual(["shutdown"]);
  root.unmount();
});

test("an app that runs is closed from under its icon; one that doesn't has nothing there", async () => {
  const apps = [app("off"), { ...app("on"), running: true }];
  const { root, press, shows } = remote({ home: { tiles: [], onAct: () => {} }, apps });
  await settle();
  expect(shows("tv-close-on")).toBe(false);
  await press("right");
  expect(shows("tv-close-on")).toBe(true);
  await press("down", "enter");
  expect(seen).toEqual(["close on"]);
  root.unmount();
});

test("the settings are sections, then their lines: Right goes in, Left and Right change a line, Back comes out and then goes home", async () => {
  const { root, press, shows } = remote({ home: { tiles: [], onAct: () => {} } });
  await press("down", "enter");
  expect([shows("tv-settings"), shows("tv-lines-first"), shows("tv-setting-set11")]).toEqual([true, true, false]);
  // Into the first section; the second line only tells, so Down passes over it (D1757).
  await press("right", "right", "left", "down", "right", "down", "enter");
  expect(seen).toEqual(["set0 1", "set0 -1", "set2 1", "set3 1"]);
  await press(...Array.from({ length: 20 }, () => "down"));
  expect(shows("tv-setting-set11")).toBe(true);
  // Back to the sections; an empty one can't be gone into; a line that opens isn't stepped back by Left, which leaves it.
  await press("escape", "down", "right");
  expect(shows("tv-lines-empty")).toBe(true);
  await press("down", "right", "right", "left", "right", "enter");
  expect(seen.slice(4)).toEqual(["zone 1", "zone 1"]);
  await press("escape", "escape");
  expect([shows("tv-settings"), shows("tv-board")]).toEqual([false, true]);
  // The ring is back on Settings.
  await press("enter");
  expect(shows("tv-settings")).toBe(true);
  root.unmount();
});

test("the player going from under the ring leaves it somewhere", () => {
  const before = homeRows({ home: { tiles: [], onAct: () => {} }, playing: FILM, apps: APPS }, 0);
  const after = { ...before, player: [] };
  const on = homeAwake(before);
  expect(on).toEqual({ scene: "home", at: { row: "player", index: 1 } });
  expect(homeStep(on, { kind: "other" }, after).state).toEqual({ scene: "home", at: { row: "apps", index: 0 } });
});

test("the ring starts on the app the person left, and where the home wakes when it is none of the apps", () => {
  const board = { home: { tiles: [], onAct: () => {} }, playing: FILM, apps: APPS };
  // The row of apps is centred on it too (`app`).
  expect(homeStart({ ...board, from: "app7" })).toEqual({ state: { scene: "home", at: { row: "apps", index: 7 } }, app: 7 });
  expect(homeStart({ ...board, from: "gone" })).toEqual({ state: homeAwake(homeRows(board, 0)), app: 0 });
  expect(homeStart(board).state).toEqual({ scene: "home", at: { row: "player", index: 1 } });
});

test("the screen's buttons slide away while Dashi's voice band is up (D1732)", async () => {
  const home = remote({ listening: true });
  await settle();
  expect(home.shows("tv-buttons-away")).toBe(true);
  expect(home.shows("tv-buttons")).toBe(false);
  const quiet = remote();
  await settle();
  expect(quiet.shows("tv-buttons")).toBe(true);
});
