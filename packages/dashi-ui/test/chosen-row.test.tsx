/**
 * The chosen row says so with a shape (CO-9, decisions.md D1105): by day a bar at its left edge in the accent's
 * ink, by night none; a tick at its end, the accent's ink by day and white by night; the sub without focus.
 */

import { expect, test } from "bun:test";
import { render, View } from "@mirinjs/metal";
import { CHECK } from "../src/glyphs.ts";
import { PickRow } from "../src/pick-row.tsx";
import { CHOSEN_BAR } from "../src/selection.tsx";
import { SidebarItem } from "../src/sidebar.tsx";
import { setAppearanceSource } from "../src/theme/appearance.ts";
import { WindowFocusContext } from "../src/theme/index.ts";
import { darkColors, lightColors } from "../src/theme/palette.ts";
import { fakeHost } from "./host.ts";
import { settle } from "./support/time.ts";

interface Node {
  type: string;
  props: Record<string, unknown>;
  children: (Node | string)[];
}

const nodes = (node: Node | string): Node[] => (typeof node === "string" ? [] : [node, ...(node.children ?? []).flatMap(nodes)]);
const bars = (tree: Node): Node[] => nodes(tree).filter((node) => node.props.absolute === true && node.props.width === CHOSEN_BAR.width);
const ticks = (tree: Node): Node[] => nodes(tree).filter((node) => node.type === "svg" && node.props.markup === CHECK);

async function drawn(dark: boolean, focused = true): Promise<Node> {
  setAppearanceSource({ subscribe: () => () => {}, isDark: () => dark });
  const host = fakeHost();
  const root = render(
    <WindowFocusContext.Provider value={focused}>
      <View>
        <SidebarItem label="Home" selected onPress={() => {}} testID="home" />
        <SidebarItem label="Documents" selected={false} onPress={() => {}} testID="documents" />
        <PickRow label="Notes" chosen onPress={() => {}} testID="notes" />
      </View>
    </WindowFocusContext.Provider>,
    host.transport,
  );
  await settle();
  const tree = JSON.parse(host.last()) as Node;
  root.unmount();
  setAppearanceSource({ subscribe: () => () => {}, isDark: () => false });
  return tree;
}

test("by day a chosen row has its bar and its tick in the accent's ink; a row not chosen has neither", async () => {
  const tree = await drawn(false);
  expect(bars(tree).map((bar) => bar.props.background)).toEqual([lightColors.accentInk, lightColors.accentInk]);
  expect(ticks(tree).map((tick) => tick.props.color)).toEqual([lightColors.accentInk, lightColors.accentInk]);
});

test("by night the deep tone says it: no bar, and the tick is white", async () => {
  const tree = await drawn(true);
  expect(bars(tree)).toEqual([]);
  expect(ticks(tree).map((tick) => tick.props.color)).toEqual([darkColors.onSelection, darkColors.onSelection]);
});

test("without focus the bar and the tick are the sub: a shape, never on", async () => {
  const tree = await drawn(false, false);
  expect(bars(tree).map((bar) => bar.props.background)).toEqual([lightColors.textMuted, lightColors.textMuted]);
  expect(ticks(tree).map((tick) => tick.props.color)).toEqual([lightColors.textMuted, lightColors.textMuted]);
});
