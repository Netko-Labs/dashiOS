/**
 * The popover names its colours to the glass floor as what it shows changes (GL-5, D1003): Control Center its words
 * on the tiles' fill (and the accent's ink on Keep Awake's page), a menu with a row that destroys red's words, the
 * rest nothing.
 */

import { expect, test } from "bun:test";
import { popoverNeeds } from "../src/menus/floor.ts";
import type { MenuContext, MenuState } from "../src/menus/types.ts";

const context: MenuContext = { appName: "Files", windows: [], focused: null, canLaunch: true, canOpenHelp: false };
const state = (popover: MenuState["popover"], app?: MenuContext["app"]): MenuState => ({
  popover,
  appName: "Files",
  context: { ...context, ...(app ? { app } : {}) },
});

test("Control Center names its tiles' words on their fill, and the accent's ink on Keep Awake's page", () => {
  expect(popoverNeeds(state({ kind: "control-center", page: "main" }), "mauve")).toEqual([{ colour: "sub", as: "words", onFill: true }]);
  expect(popoverNeeds(state({ kind: "control-center", page: "keepawake" }), "teal")).toEqual([
    { colour: "sub", as: "words", onFill: true },
    { colour: "teal", as: "words", onFill: true },
  ]);
});

test("a menu with a row that destroys names red; one without, and the panels, name nothing", () => {
  const app = {
    pid: 9,
    menus: [{ id: "file", title: "File", items: [{ kind: "item" as const, id: "trash", label: "Move to Trash", enabled: true, destructive: true as const }] }],
  };
  expect(popoverNeeds(state({ kind: "menu", id: "app:file", x: 0 }, app), "mauve")).toEqual([{ colour: "red", as: "words" }]);
  expect(popoverNeeds(state({ kind: "menu", id: "window", x: 0 }), "mauve")).toEqual([]);
  expect(popoverNeeds(state({ kind: "keep-awake", right: 0 }), "mauve")).toEqual([]);
  expect(popoverNeeds({ popover: null, appName: null, context: null }, "mauve")).toEqual([]);
});

test("the banners name their apps' glyph colours as marks, and red's dot when one is critical; a quiet line nothing", async () => {
  const { bannerNeeds } = await import("../src/notifications/floor.ts");
  const { dashiconPath } = await import("../src/shared/icons/index.ts");
  const banner = (key: string, urgency: "normal" | "critical" = "normal", quiet = false) => ({
    imagePath: "",
    appIcon: dashiconPath(key),
    desktopEntry: "",
    urgency,
    ...(quiet ? { quiet: true as const } : {}),
  });
  expect(bannerNeeds([banner("files"), banner("calendar", "critical")])).toEqual([
    { colour: "blue", as: "mark", onFill: true },
    { colour: "red", as: "mark", onFill: true },
  ]);
  expect(bannerNeeds([banner("keep-awake", "normal", true)])).toEqual([]);
  expect(bannerNeeds([])).toEqual([]);
});

test("the widget area names its widgets' colours as marks", () => {
  expect(popoverNeeds({ popover: { kind: "notification-center" }, appName: null, context: null }, "mauve", ["red", "sky"])).toEqual([
    { colour: "red", as: "mark" },
    { colour: "sky", as: "mark" },
  ]);
});
