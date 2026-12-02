/** The sign-in's sheet (LK-4, LK-12): the veil where glass is drawn, the wash where it isn't, solid under Reduce Transparency. */

import { expect, test } from "bun:test";
import { render } from "@mirinjs/metal";
import { SignInSheet } from "../src/sign-in/index.ts";
import { CLEAR, GLASS, LOGIN, LOGIN_LIGHT } from "../src/theme/index.ts";
import { fakeHost } from "./host.ts";
import { settle } from "./support/time.ts";

interface Node {
  type: string;
  props: Record<string, unknown>;
  children?: unknown[];
}

const isNode = (child: unknown): child is Node => typeof child === "object" && child !== null && "props" in child;

function find(tree: Node, id: unknown): Node | undefined {
  if (tree.props.id === id) return tree;
  for (const child of tree.children ?? []) {
    const found = isNode(child) ? find(child, id) : undefined;
    if (found) return found;
  }
  return undefined;
}

async function sheet(mode: "light" | "dark", frosted: boolean, solid: boolean): Promise<Node | undefined> {
  const host = fakeHost();
  const root = render(<SignInSheet mode={mode} colors={mode === "dark" ? LOGIN : LOGIN_LIGHT} frosted={frosted} solid={solid} />, host.transport);
  await settle();
  const node = find(JSON.parse(host.last()) as Node, root.nodeId("lock-sheet"));
  root.unmount();
  return node;
}

const fill = (node: Node | undefined): string => String(node?.props.background ?? "").toUpperCase();

test("Reduce Transparency's sheet is solid milk by day and black by night, with no glass asked for", async () => {
  const day = await sheet("light", true, true);
  expect(fill(day)).toBe(GLASS.veil.light.solid.toUpperCase());
  expect(day?.props.material).toBeUndefined();
  expect(fill(await sheet("dark", true, true))).toBe(GLASS.veil.dark.solid.toUpperCase());
});

test("where no glass is drawn the sheet is the wash; at rest there is none", async () => {
  expect(fill(await sheet("dark", true, false))).toBe(LOGIN.ground.toUpperCase());
  expect(fill(await sheet("light", false, false))).toBe(CLEAR.toUpperCase());
});
