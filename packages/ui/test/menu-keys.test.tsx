import { expect, test } from "bun:test";
import { type NativeEvent, render } from "@mirinjs/metal";
import { PopupMenu } from "../src/open-menu.tsx";
import { MENU_SEPARATOR, type MenuEntry } from "../src/popup-menu.tsx";
import { fakeHost } from "./host.ts";
import { windowKey } from "./support/controls-view.ts";
import { fakeClockEachTest, settle } from "./support/time.ts";

fakeClockEachTest();

// An open menu takes the keyboard on metal-ui's layer and roving focus (menu-keys.ts): its rows are one focus group,
// the lit row is where the keyboard is. What stays Dashi's: it opens with nothing lit (or its ticked row), ↓ and ↑
// from there light the first and the last row, the pointer lights a row and leaving puts it out, Return picks the
// lit row, typing a row's first letters lights it, and Esc closes it.

interface Mounted {
  root: ReturnType<typeof render>;
  host: ReturnType<typeof fakeHost>;
  key: (name: string, text?: string) => Promise<void>;
  hover: (testID: string, hovered: boolean) => Promise<void>;
  lit: () => string[];
}

async function mount(items: MenuEntry[], heard: string[]): Promise<Mounted> {
  const host = fakeHost();
  const root = render(<PopupMenu testID="m" x={40} y={40} items={items} onClose={() => heard.push("closed")} />, host.transport);
  await settle();
  const emit = async (event: NativeEvent): Promise<void> => {
    host.emit(event);
    await settle();
  };
  return {
    root,
    host,
    key: (name, text) => emit({ ...windowKey(root.nodeId("m:keys") as string, name), ...(text ? { text } : {}) }),
    hover: (testID, hovered) => emit({ type: "hover", nodeId: root.nodeId(testID) as string, hovered }),
    // The rows drawn lit: a screen reader hears each as selected.
    lit: () => {
      const selected = new Set(nodes(host.last()).flatMap((node) => (node.access?.selected === true && node.id ? [node.id] : [])));
      return items.flatMap((item) => ("label" in item && selected.has(root.nodeId(`m:${item.label}`) ?? "") ? [item.label] : []));
    },
  };
}

interface WireNode {
  id?: string;
  access?: { role?: string; selected?: boolean };
  focusRingColor?: string;
}

/** Every view's props in a sent tree. */
function nodes(tree: string): WireNode[] {
  const found: WireNode[] = [];
  const walk = (node: { props?: WireNode; children?: unknown[] }): void => {
    if (node.props) found.push(node.props);
    for (const child of node.children ?? []) if (typeof child === "object" && child !== null) walk(child);
  };
  walk(JSON.parse(tree));
  return found;
}

const rows = (heard: string[]): MenuEntry[] => [
  { label: "Cut", onPress: () => heard.push("Cut") },
  { label: "Copy", onPress: () => heard.push("Copy") },
  { label: "Paste", disabled: true, onPress: () => heard.push("Paste") },
  MENU_SEPARATOR,
  { label: "Move to Trash", destructive: true, onPress: () => heard.push("Trash") },
];

test("it opens with nothing lit; ↓ lights the first row, skips what can't be picked, and Return picks", async () => {
  const heard: string[] = [];
  const menu = await mount(rows(heard), heard);
  expect(menu.lit()).toEqual([]);
  await menu.key("down");
  expect(menu.lit()).toEqual(["Cut"]);
  await menu.key("down");
  await menu.key("down");
  expect(menu.lit()).toEqual(["Move to Trash"]);
  await menu.key("down");
  expect(menu.lit()).toEqual(["Move to Trash"]);
  await menu.key("enter");
  expect(heard).toEqual(["closed", "Trash"]);
  menu.root.unmount();
});

test("↑ from nothing lights the last row; Esc closes it, nothing picked", async () => {
  const heard: string[] = [];
  const menu = await mount(rows(heard), heard);
  await menu.key("up");
  expect(menu.lit()).toEqual(["Move to Trash"]);
  await menu.key("escape");
  expect(heard).toEqual(["closed"]);
  menu.root.unmount();
});

test("the pointer lights the row it is over and puts it out as it leaves; Return picks what the pointer lit", async () => {
  const heard: string[] = [];
  const menu = await mount(rows(heard), heard);
  await menu.hover("m:Copy", true);
  expect(menu.lit()).toEqual(["Copy"]);
  await menu.hover("m:Copy", false);
  expect(menu.lit()).toEqual([]);
  await menu.key("enter");
  expect(heard).toEqual([]);
  await menu.hover("m:Cut", true);
  await menu.key("enter");
  expect(heard).toEqual(["closed", "Cut"]);
  menu.root.unmount();
});

test("typing a row's first letter lights it; a disabled row is never lit", async () => {
  const heard: string[] = [];
  const menu = await mount(rows(heard), heard);
  await menu.key("c", "c");
  expect(menu.lit()).toEqual(["Cut"]);
  await menu.key("c", "c");
  expect(menu.lit()).toEqual(["Copy"]);
  await menu.key("p", "p");
  expect(menu.lit()).toEqual(["Copy"]);
  await menu.hover("m:Paste", true);
  expect(menu.lit()).toEqual(["Copy"]);
  menu.root.unmount();
});

test("a ticked row opens lit, and its rows are one focus group with no ring of their own (the lit row is the ring)", async () => {
  const menu = await mount(
    [
      { label: "A4", checked: false, onPress: () => {} },
      { label: "US Letter", checked: true, onPress: () => {} },
    ],
    [],
  );
  expect(menu.lit()).toEqual(["US Letter"]);
  const tree = menu.host.last();
  expect(tree).toContain('"focusGroup":true');
  expect(tree).toContain('"focusTrap":true');
  const items = nodes(tree).filter((node) => node.access?.role === "menuitem");
  expect(items.map((node) => node.focusRingColor)).toEqual(["#00000000", "#00000000"]);
  menu.root.unmount();
});
