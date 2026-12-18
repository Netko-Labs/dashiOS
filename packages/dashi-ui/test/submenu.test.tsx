import { expect, test } from "bun:test";
import { type NativeEvent, render } from "@mirinjs/metal";
import { MENU, placeSubmenu } from "../src/menu-place.ts";
import { PopupMenu } from "../src/open-menu.tsx";
import { MENU_SEPARATOR, type MenuEntry, type MenuItem } from "../src/popup-menu.tsx";
import { SUBMENU_DELAY_MS } from "../src/submenu.tsx";
import { fakeHost } from "./host.ts";
import { windowKey } from "./support/controls-view.ts";
import { fakeClockEachTest, settle } from "./support/time.ts";

fakeClockEachTest();

// The submenu contract (v10 menus, mockup 7): a row with `items` shows ▸, opens its child on a rest of
// SUBMENU_DELAY_MS, a click, → or Return; ← and Esc close the child only; the row stays lit while its
// child is open; a click on a child's row closes the whole menu; the child flips left at the window's edge.

const recent = (heard: string[]): MenuEntry[] => [
  { label: "Open…", keys: "❖O", onPress: () => heard.push("Open") },
  {
    label: "Open Recent",
    items: [
      { label: "harbour.jpg", onPress: () => heard.push("harbour") },
      { label: "field-guide.pdf", onPress: () => heard.push("field-guide") },
      MENU_SEPARATOR,
      { label: "Clear Recents", onPress: () => heard.push("Clear") },
    ],
  },
  MENU_SEPARATOR,
  { label: "Details", keys: "❖I", onPress: () => heard.push("Details") },
];

async function mount(heard: string[]) {
  const host = fakeHost();
  const root = render(<PopupMenu testID="m" x={40} y={40} items={recent(heard)} onClose={() => heard.push("closed")} />, host.transport);
  await settle();
  const emit = async (event: NativeEvent, ms = 0): Promise<void> => {
    host.emit(event);
    await settle(ms);
  };
  const id = (testID: string): string => root.nodeId(testID) ?? "";
  return {
    root,
    host,
    shown: (testID: string): boolean => root.nodeId(testID) !== undefined,
    key: (name: string) => emit(windowKey(id("m:keys"), name)),
    hover: (testID: string, hovered: boolean, ms = 0) => emit({ type: "hover", nodeId: id(testID), hovered }, ms),
    press: (testID: string) => emit({ type: "press", nodeId: id(testID) }),
    wait: (ms: number) => settle(ms),
    selected: (testID: string): boolean => host.last().includes(`"id":"${id(testID)}"`) && litIds(host.last()).has(id(testID)),
  };
}

/** The ids of the rows drawn lit: a screen reader hears each as selected. */
function litIds(tree: string): Set<string> {
  const found = new Set<string>();
  const walk = (node: { props?: { id?: string; access?: { selected?: boolean } }; children?: unknown[] }): void => {
    if (node.props?.access?.selected === true && node.props.id) found.add(node.props.id);
    for (const child of node.children ?? []) if (typeof child === "object" && child !== null) walk(child);
  };
  walk(JSON.parse(tree));
  return found;
}

const CHILD = "m:Open Recent:items";

test("a submenu's row shows ▸ and no key hint; its child opens after a rest, not before", async () => {
  const heard: string[] = [];
  const menu = await mount(heard);
  expect(menu.shown("m:Open Recent:submenu")).toBe(true);
  await menu.hover("m:Open Recent", true, SUBMENU_DELAY_MS - 50);
  expect(menu.shown(CHILD)).toBe(false);
  await menu.wait(60);
  expect(menu.shown(CHILD)).toBe(true);
  // On to the child: the row stays lit while its child is open, and a click on the child's row closes it all.
  await menu.hover("m:Open Recent", false);
  await menu.hover(`${CHILD}:field-guide.pdf`, true, SUBMENU_DELAY_MS);
  expect(menu.shown(CHILD)).toBe(true);
  expect(menu.selected("m:Open Recent")).toBe(true);
  await menu.press(`${CHILD}:field-guide.pdf`);
  expect(heard).toEqual(["closed", "field-guide"]);
  menu.root.unmount();
});

test("resting on another row closes the child; a click on the submenu's row opens it at once and does nothing else", async () => {
  const heard: string[] = [];
  const menu = await mount(heard);
  await menu.press("m:Open Recent");
  expect(menu.shown(CHILD)).toBe(true);
  expect(heard).toEqual([]);
  await menu.hover("m:Details", true, SUBMENU_DELAY_MS);
  expect(menu.shown(CHILD)).toBe(false);
  menu.root.unmount();
});

test("→ opens the child with its first row lit, ↓ moves in it, ← closes it and the keys go back to its row", async () => {
  const heard: string[] = [];
  const menu = await mount(heard);
  await menu.key("down");
  await menu.key("down");
  expect(menu.selected("m:Open Recent")).toBe(true);
  await menu.key("right");
  expect(menu.selected(`${CHILD}:harbour.jpg`)).toBe(true);
  await menu.key("down");
  await menu.key("down");
  expect(menu.selected(`${CHILD}:Clear Recents`)).toBe(true);
  await menu.key("left");
  expect(menu.shown(CHILD)).toBe(false);
  expect(menu.selected("m:Open Recent")).toBe(true);
  // Return opens it too, and Return in the child picks its row and closes everything.
  await menu.key("enter");
  await menu.key("enter");
  expect(heard).toEqual(["closed", "harbour"]);
  menu.root.unmount();
});

test("Esc closes the child only; a second Esc closes the menu", async () => {
  const heard: string[] = [];
  const menu = await mount(heard);
  await menu.press("m:Open Recent");
  await menu.key("escape");
  expect(menu.shown(CHILD)).toBe(false);
  expect(heard).toEqual([]);
  await menu.key("escape");
  expect(heard).toEqual(["closed"]);
  menu.root.unmount();
});

test("the child sits beside its row, overlapping by 3, and flips to the left near the window's right edge", () => {
  const parent = { x: 100, y: 50, width: 200 };
  const size = { width: 180, height: 120 };
  // Row 1 starts 32 below the menu's top (edge 1, padding 5, one 26 row): the child's first row is level with it.
  expect(placeSubmenu(parent, 32, size, { width: 1000, height: 800 })).toEqual({ x: 297, y: 76 });
  const near = { x: 400, y: 50, width: 200 };
  expect(placeSubmenu(near, 32, size, { width: 700, height: 800 })).toEqual({ x: 400 - 180 + MENU.submenuOverlap, y: 76 });
  // No room on either side: slid back inside the window.
  expect(placeSubmenu(parent, 32, size, { width: 400, height: 800 }).x).toBe(400 - MENU.margin - 180);
  // Near the bottom it slides up inside.
  expect(placeSubmenu(parent, 32, size, { width: 1000, height: 150 }).y).toBe(150 - MENU.margin - 120);
});

test("the type demands an action of a plain row, and none of a submenu's", () => {
  // @ts-expect-error: a plain row without onPress
  const plain: MenuItem = { label: "Copy" };
  // @ts-expect-error: a submenu's row has no action of its own
  const both: MenuItem = { label: "Open With", items: [], onPress: () => {} };
  const sub: MenuItem = { label: "Open With", items: [{ label: "Preview", onPress: () => {} }] };
  expect([plain, both, sub].length).toBe(3);
});
