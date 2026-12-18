/**
 * The Window menu's Move to New Desktop counts the Desktops of the window's
 * own screen, where the new one is made: 16 across two screens no longer hide
 * it while that screen has room (review 06, desktop.md; D1712).
 */

import { expect, test } from "bun:test";
import type { CompositorWindow } from "../src/compositor/wire.ts";
import { buildMenu } from "../src/menus/model.ts";
import type { MenuContext } from "../src/menus/types.ts";
import { win } from "./support/spaces-fullscreen.ts";

const range = (from: number, count: number): number[] => Array.from({ length: count }, (_, at) => from + at);

function newDesktop(rows: { screen: string; spaces: number[] }[], window: CompositorWindow) {
  const count = rows.reduce((sum, row) => sum + row.spaces.length, 0);
  const ctx: MenuContext = {
    appName: "App",
    windows: [window],
    focused: window,
    canLaunch: false,
    canOpenHelp: false,
    desktops: { labels: range(0, count).map((at) => `Desktop ${at + 1}`), current: 0, rows: rows.map((row) => ({ ...row, current: row.spaces[0] ?? 0 })) },
  };
  return buildMenu("window", ctx).find((entry) => entry.kind === "item" && entry.label === "Move to New Desktop");
}

test("eight Desktops on each of two screens: a window can still go to a new one on its own screen", () => {
  const entry = newDesktop(
    [
      { screen: "eDP-1", spaces: range(0, 8) },
      { screen: "HDMI-1", spaces: range(8, 8) },
    ],
    win(1, 9),
  );
  expect(entry?.kind === "item" ? entry.action : null).toEqual({ kind: "move-to-space", window: 1, space: "new", screen: "HDMI-1" });
});

test("a screen with sixteen Desktops has no room for another", () => {
  const rows = [
    { screen: "eDP-1", spaces: range(0, 16) },
    { screen: "HDMI-1", spaces: range(16, 2) },
  ];
  expect(newDesktop(rows, win(1, 3))).toBeUndefined();
  expect(newDesktop(rows, win(1, 17))).toBeDefined();
});
