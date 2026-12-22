import { expect, test } from "bun:test";
import { GLASS, lightColors, MENU } from "@dashios/ui";
import { type NativeTransport, render } from "@mirinjs/metal";
import { BarDropdown } from "../src/menus/lib/view.tsx";
import type { MenuEntry } from "../src/menus/types.ts";
import { settle } from "./support/time.ts";

// 0.6 menus: the menu bar's dropdown drew its own rows (22 tall, 6 in, a 14 gutter) and a white edge that
// vanished on a light window. It draws every menu's row now, with the menus' edge, and stays on its screen.

interface Drawn {
  type: string;
  props: Record<string, unknown>;
  children?: unknown[];
}
const isDrawn = (child: unknown): child is Drawn => typeof child === "object" && child !== null && "props" in child;
const find = (node: Drawn, id: string): Drawn | undefined =>
  node.props.id === id
    ? node
    : (node.children ?? [])
        .filter(isDrawn)
        .map((child) => find(child, id))
        .find(Boolean);

test("the menu bar's dropdown draws every menu's rows and edge, inside the screen", async () => {
  const trees: string[] = [];
  const transport: NativeTransport = { send: (tree) => trees.push(tree), onEvent() {}, onClose() {}, simulate() {}, close() {} };
  const entries: MenuEntry<string>[] = [
    { kind: "item", label: "Undo", keys: "❖Z", action: "undo" },
    { kind: "separator" },
    { kind: "item", label: "Show Sidebar", checked: true, action: "sidebar" },
    { kind: "item", label: "Can't", action: null },
  ];
  const root = render(<BarDropdown entries={entries} x={1250} room={{ width: 1280, height: 772 }} onChoose={() => {}} onClose={() => {}} />, transport);
  await settle();
  const tree = JSON.parse(trees.at(-1) ?? "{}") as Drawn;
  const panel = find(tree, root.nodeId("menu-panel") ?? "");
  // Regular glass (D782): its solid twin where the host draws none, with the menu's edge; the rows on it.
  expect(panel?.props).toMatchObject({ cornerRadius: MENU.radius, borderColor: lightColors.menuEdge, background: GLASS.levels.regular.light.solid });
  const inner = (panel?.children ?? []).filter(isDrawn)[0];
  expect(inner?.props).toMatchObject({ padding: MENU.padding });
  expect(inner?.props.background).toBeUndefined();
  // Its least width (not drawn yet) kept 6 inside the screen's right side.
  expect(panel?.props.left).toBe(1280 - MENU.margin - 230);
  for (const label of ["Undo", "Show Sidebar", "Can't"]) {
    const row = find(tree, root.nodeId(`menu-row:${label}`) ?? "");
    expect(row?.props).toMatchObject({ height: MENU.row, paddingX: MENU.inset });
  }
  root.unmount();
});
