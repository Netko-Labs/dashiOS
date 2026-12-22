import { expect, test } from "bun:test";
import { MENU, SUBMENU_DELAY_MS } from "@dashios/ui";
import { type NativeEvent, render, View } from "@mirinjs/metal";
import { enabledIds } from "../apps/kit/index.ts";
import { BarDropdown } from "../src/menus/lib/view.tsx";
import type { MenuEntry } from "../src/menus/types.ts";
import { enabledItem } from "../src/shared/app-menus/protocol.ts";
import { parseMenus } from "../src/shared/app-menus/rows.ts";
import { fakeHost } from "./support/editor-view.ts";
import { fakeClock, settle } from "./support/time.ts";

// The submenu contract in the shell (v10 menus, mockup 7): an app publishes a row with `items`, a tray app's
// submenu comes flattened and is nested again (status-menu.ts); the bar's dropdown draws ▸ and opens the
// child beside the row, on the left at the screen's edge; ← and Esc close it, → and Return open it.

test("an app's submenu row parses one level deep; its rows share the ids and the limits; it is never chosen itself", () => {
  const menus = parseMenus([
    {
      id: "file",
      items: [
        { id: "open", label: "Open…" },
        { id: "recent", label: "Open Recent", items: [{ id: "r0", label: "harbour.jpg" }, { type: "separator" }, { id: "clear", label: "Clear Recents" }] },
        { id: "off", label: "Off", enabled: false, items: [{ id: "inside", label: "Inside" }] },
      ],
    },
  ]);
  expect(Array.isArray(menus)).toBeTrue();
  if (!Array.isArray(menus)) return;
  expect(enabledItem(menus, "r0")?.label).toBe("harbour.jpg");
  expect(enabledItem(menus, "recent")).toBeNull();
  expect(enabledItem(menus, "inside")).toBeNull();
  // Twice deep, an id used twice, or a list that isn't one: the whole message is refused.
  const deep = parseMenus([{ id: "file", items: [{ id: "a", label: "A", items: [{ id: "b", label: "B", items: [] }] }] }]);
  expect(Array.isArray(deep)).toBeFalse();
  const twice = parseMenus([
    {
      id: "file",
      items: [
        { id: "a", label: "A", items: [{ id: "x", label: "X" }] },
        { id: "x", label: "X" },
      ],
    },
  ]);
  expect(Array.isArray(twice)).toBeFalse();
  expect(Array.isArray(parseMenus([{ id: "file", items: [{ id: "a", label: "A", items: "no" }] }]))).toBeFalse();
});

test("the kit's enabled ids are a submenu's rows, never the submenu's own, none in a disabled one", () => {
  const ids = enabledIds([
    {
      id: "file",
      items: [
        { id: "recent", label: "Open Recent", items: [{ id: "r0", label: "harbour.jpg" }] },
        { id: "off", label: "Off", enabled: false, items: [{ id: "inside", label: "Inside" }] },
      ],
    },
  ]);
  expect([...ids]).toEqual(["r0"]);
});

const windowKey = (nodeId: string, key: string): NativeEvent => ({
  type: "windowkey",
  nodeId,
  key,
  ctrl: false,
  alt: false,
  shift: false,
  meta: false,
  repeat: false,
});

const syncing: MenuEntry<string>[] = [
  { kind: "item", label: "Up to date", action: null },
  { kind: "separator" },
  { kind: "item", label: "Open Sync Folder", action: "folder" },
  {
    kind: "item",
    label: "Pause Syncing",
    action: null,
    items: [
      { kind: "item", label: "For 1 Hour", action: "1h" },
      { kind: "item", label: "For 8 Hours", action: "8h" },
    ],
  },
  { kind: "item", label: "Quit Sync", action: "quit" },
];

async function mountBar(chosen: string[]) {
  const host = fakeHost();
  // A status item's menu at the screen's right edge: its child has no room on the right.
  const root = render(
    <View style={{ width: 1280, height: 772 }}>
      <BarDropdown
        entries={syncing}
        x={1274}
        alignRight
        room={{ width: 1280, height: 772 }}
        onChoose={(a) => chosen.push(a)}
        onClose={() => chosen.push("closed")}
      />
    </View>,
    host.transport,
  );
  await settle();
  const id = (testID: string): string => root.nodeId(testID) ?? "";
  const emit = async (event: NativeEvent, ms = 0): Promise<void> => {
    host.emit(event);
    await settle(ms);
  };
  return {
    root,
    shown: (testID: string): boolean => root.nodeId(testID) !== undefined,
    key: (name: string) => emit(windowKey(id("menu-panel"), name)),
    hover: (testID: string, ms = 0) => emit({ type: "hover", nodeId: id(testID), hovered: true }, ms),
    press: (testID: string) => emit({ type: "press", nodeId: id(testID) }),
    left: (testID: string): number => {
      const tree = host.trees.at(-1) ?? "";
      const match = new RegExp(`"id":"${id(testID)}"[^}]*?"left":(-?[\\d.]+)`).exec(tree);
      return Number(match?.[1] ?? Number.NaN);
    },
  };
}

test("the bar's submenu row shows ▸; a rest opens its child to the left at the screen's edge, a click on its row chooses", async () => {
  const clock = fakeClock();
  const chosen: string[] = [];
  const bar = await mountBar(chosen);
  expect(bar.shown("menu-row:Pause Syncing:submenu")).toBeTrue();
  await bar.hover("menu-row:Pause Syncing", SUBMENU_DELAY_MS);
  expect(bar.shown("menu-panel:child")).toBeTrue();
  expect(bar.left("menu-panel:child")).toBe(bar.left("menu-panel") - 230 + MENU.submenuOverlap);
  await bar.press("menu-row:For 8 Hours");
  expect(chosen).toEqual(["8h"]);
  bar.root.unmount();
  clock.restore();
});

test("→ on the submenu's row opens it lit, ↓ and Return choose in it; ← closes it", async () => {
  const chosen: string[] = [];
  const bar = await mountBar(chosen);
  await bar.key("down");
  await bar.key("down");
  await bar.key("right");
  expect(bar.shown("menu-panel:child")).toBeTrue();
  await bar.key("left");
  expect(bar.shown("menu-panel:child")).toBeFalse();
  await bar.key("enter");
  await bar.key("down");
  await bar.key("enter");
  expect(chosen).toEqual(["8h"]);
  bar.root.unmount();
});
