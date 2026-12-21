import { expect, test } from "bun:test";
import { MENU } from "@dashios/ui";
import { type NativeEvent, render, View } from "@mirinjs/metal";
import { listenDesktopPress, runDesktopAction, shownApps } from "../src/boot/lib/desktop-menu.tsx";
import type { CompositorEvent, CompositorWindow } from "../src/compositor/index.ts";
import { DesktopDropdown, type DesktopMenuAction, desktopEntries, type Menus } from "../src/menus/index.ts";
import { placeDropdown } from "../src/menus/lib/place.ts";
import { fakeHost } from "./support/editor-view.ts";
import { settle } from "./support/time.ts";

// The desktop's menu (v10 menus, 6; D1733): a right press on the bare wallpaper opens it there, with the
// approved rows; Pause Wallpaper joins them while the wallpaper is a video; each row does what it says.

const labels = (video: Parameters<typeof desktopEntries>[0]) => desktopEntries(video).map((entry) => (entry.kind === "item" ? entry.label : "-"));

test("its rows are the mockup's, and a video adds Pause (or Resume) Wallpaper above Show Desktop", () => {
  expect(labels(null)).toEqual(["Change Wallpaper", "Edit Widgets", "-", "Display Settings", "-", "Show Desktop"]);
  expect(labels({ paused: false })).toEqual(["Change Wallpaper", "Edit Widgets", "-", "Display Settings", "-", "Pause Wallpaper", "Show Desktop"]);
  expect(labels({ paused: true })).toContain("Resume Wallpaper");
});

test("it opens at the point, and flips left or up where it would run off the screen", () => {
  const room = { width: 1280, height: 772 };
  const size = { width: 230, height: 130 };
  expect(placeDropdown({ kind: "point", x: 300, y: 200 }, size, room)).toEqual({ left: 300, top: 200 });
  expect(placeDropdown({ kind: "point", x: 1200, y: 700 }, size, room)).toEqual({ left: 970, top: 570 });
  expect(placeDropdown({ kind: "point", x: 100, y: 700 }, { width: 230, height: 760 }, room).top).toBe(MENU.margin);
});

const window = (id: number, appId: string, extra: Partial<CompositorWindow> = {}): CompositorWindow => ({
  id,
  appId,
  title: appId,
  pid: id,
  focused: false,
  state: "normal",
  frame: { x: 0, y: 30, width: 400, height: 300 },
  titleBar: 38,
  ...extra,
});

test("Show Desktop hides each app on screen once, and leaves the minimized, hidden and away ones", async () => {
  const windows = [
    window(1, "dev.dashi.notes"),
    window(2, "dev.dashi.notes", { pid: 1 }),
    window(3, "dev.dashi.files", { state: "minimized", frame: null }),
    window(4, "dev.dashi.preview", { frame: null, away: { x: 0, y: 30, width: 400, height: 300 } }),
    window(5, "dev.dashi.calendar"),
  ];
  expect(shownApps(windows).map((each) => each.id)).toEqual([1, 5]);
  const hidden: number[] = [];
  const opened: string[] = [];
  const held: boolean[] = [];
  const compositor = { windows: async () => windows, hide: async ({ window: id }: { window: number }) => void hidden.push(id) };
  const needs = {
    compositor: compositor as never,
    menus: () =>
      ({ controller: { openPopover: async (popover: { kind: string }, output?: string) => void opened.push(`${popover.kind}:${output}`) } }) as never,
    live: () => ({ isHeld: () => false, hold: (on: boolean) => void held.push(on) }) as never,
    openSettings: (pane: string) => void opened.push(pane),
  };
  for (const action of ["show-desktop", "wallpaper", "displays", "widgets", "pause-wallpaper"] satisfies DesktopMenuAction[]) {
    await runDesktopAction(action, needs, "eDP-1");
  }
  expect(hidden).toEqual([1, 5]);
  expect(opened).toEqual(["wallpaper", "displays", "notification-center:eDP-1"]);
  expect(held).toEqual([true]);
});

test("a desktop press opens the menu on its screen, under the bar", () => {
  const heard: ((event: CompositorEvent) => void)[] = [];
  const compositor = {
    on: (listener: (event: CompositorEvent) => void) => {
      heard.push(listener);
      return () => {};
    },
  };
  const opened: unknown[] = [];
  const menus = { controller: { openPopover: async (...args: unknown[]) => void opened.push(args) } } as unknown as Menus;
  listenDesktopPress(compositor as never, menus, () => 30);
  heard[0]?.({ event: "desktop-press", output: "eDP-1", x: 640, y: 400 } as CompositorEvent);
  expect(opened).toEqual([[{ kind: "desktop-menu", x: 640, y: 370 }, "eDP-1", "Desktop"]]);
});

test("the menu draws the approved rows at the point; a click on a row closes it, then runs", async () => {
  const host = fakeHost();
  const heard: string[] = [];
  const root = render(
    <View style={{ width: 1280, height: 772 }}>
      <DesktopDropdown
        x={300}
        y={200}
        room={{ width: 1280, height: 772 }}
        video={null}
        close={() => heard.push("closed")}
        escape={() => heard.push("escape")}
        run={(action) => heard.push(action)}
      />
    </View>,
    host.transport,
  );
  await settle();
  for (const label of ["Change Wallpaper", "Edit Widgets", "Display Settings", "Show Desktop"]) expect(root.nodeId(`menu-row:${label}`)).toBeDefined();
  host.emit({ type: "press", nodeId: root.nodeId("menu-row:Change Wallpaper") ?? "" } satisfies NativeEvent);
  await settle();
  expect(heard).toEqual(["closed", "wallpaper"]);
  root.unmount();
});
