import { expect, test } from "bun:test";
import { render } from "@mirinjs/metal";
import { PopupMenu } from "../src/popup-menu.tsx";
import { fakeHost } from "./host.ts";
import { settle } from "./support/time.ts";

// With a menu open, a right click somewhere else closes it and opens that place's menu in the same click: the
// menu's outside takes the right press, closes, and hands the press on (mirin's passRightPress), while a right
// press on the menu itself stays there.

interface Node {
  props: Record<string, unknown>;
  children?: unknown[];
}
const isNode = (child: unknown): child is Node => typeof child === "object" && child !== null && "props" in child;
function find(node: Node, id: string | undefined): Node | undefined {
  if (id !== undefined && node.props.id === id) return node;
  return (node.children ?? []).map((child) => (isNode(child) ? find(child, id) : undefined)).find(Boolean);
}

const items = [{ label: "Open", onPress: () => {} }];
const modifiers = { shift: false, control: false, alt: false, super: false };

async function openMenu(onClose: () => void) {
  const host = fakeHost();
  const root = render(<PopupMenu testID="item" x={40} y={40} items={items} onClose={onClose} />, host.transport);
  await settle();
  host.emit({ type: "protocol", nodeId: "root", patches: 1, passRightPress: true });
  await settle();
  const tree = (): Node => JSON.parse(host.trees.findLast((line) => line.startsWith('{"type"')) ?? "{}") as Node;
  return { host, root, tree };
}

test("a right press outside an open menu closes it and goes on to what is under it", async () => {
  let closed = 0;
  const { host, root, tree } = await openMenu(() => closed++);
  const away = root.nodeId("item:away");
  const outside = find(tree(), away);
  expect(outside?.props.onContextMenu).toBe(true);
  expect(outside?.props.passRightPress).toBe(true);
  if (away === undefined) throw new Error("no menu");
  host.emit({ type: "contextmenu", nodeId: away, x: 300, y: 200, modifiers });
  await settle();
  expect(closed).toBe(1);
  root.unmount();
});

test("a right press on the menu itself neither closes it nor passes on", async () => {
  let closed = 0;
  const { host, root, tree } = await openMenu(() => closed++);
  const card = root.nodeId("item");
  const menu = find(tree(), card);
  expect(menu?.props.onContextMenu).toBe(true);
  expect(menu?.props.passRightPress).toBeUndefined();
  if (card === undefined) throw new Error("no menu");
  host.emit({ type: "contextmenu", nodeId: card, x: 50, y: 50, modifiers });
  await settle();
  expect(closed).toBe(0);
  root.unmount();
});
