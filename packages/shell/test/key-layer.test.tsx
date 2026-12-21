/**
 * Hold ❖ for the key layer (D1134, D1222): a control with a key wears it, a raised keycap hung under it (its glyph in
 * sight), only while the shell says ❖ is held (the menus channel's `keys`), nothing at rest; the Dock's first nine apps
 * wear ⌥❖1–⌥❖9 above their tiles and those keys press them from anywhere; holding ❖ no longer opens the shortcut sheet,
 * which stays in Help.
 */

import { expect, test } from "bun:test";
import { KEY_OVER, KEYCAP, KeyLayer, type KeyLayerSource, keyPlace, SEGMENTED_WINDOW, Segmented, ToolbarButton, TooltipLayer } from "@dashios/ui";
import { type NativeEvent, type NativeTransport, render, View } from "@mirinjs/metal";
import type { ReactElement } from "react";
import { type MenuSocketHandlers, MenusClient } from "../apps/kit/menus.ts";
import { dockKeys, slotKey } from "../src/dock/keys.ts";
import { DockIcon } from "../src/dock/lib/icon.tsx";
import { KEYMAP } from "../src/keymap/keymap.ts";
import { parseShellMessage } from "../src/shared/app-menus/protocol.ts";
import { runBinding } from "../src/shortcuts.ts";
import { settle } from "./support/time.ts";

const fake = (): NativeTransport => ({ send() {}, onEvent() {}, onClose() {}, simulate() {}, close() {} });

interface Node {
  props: Record<string, unknown>;
  children?: (Node | string)[];
}
const views = (node: Node | string): Node[] => (typeof node === "string" ? [] : [node, ...(node.children ?? []).flatMap(views)]);

/** A key layer the test holds and lets go. */
function held(): KeyLayerSource & { set(shown: boolean): void } {
  let shown = false;
  const listeners = new Set<() => void>();
  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    shown: () => shown,
    set(next) {
      shown = next;
      for (const listener of listeners) listener();
    },
  };
}

async function nodeIds(element: ReactElement, source: ReturnType<typeof held>, ids: readonly string[]) {
  const root = render(<KeyLayer source={source}>{element}</KeyLayer>, fake());
  await settle();
  const at = () => ids.map((id) => root.nodeId(id) !== undefined);
  return { at, root };
}

test("a control wears its key only while ❖ is held: the toolbar's buttons and a segment's", async () => {
  const source = held();
  const tools = (
    <View>
      <ToolbarButton testID="back" glyph="<svg/>" tooltip="Back" keys="❖[" onPress={() => {}} />
      <ToolbarButton testID="more" glyph="<svg/>" tooltip="More" onPress={() => {}} />
      <Segmented
        testID="view"
        options={[
          { value: "icons", label: "Icons", glyph: "<svg/>", keys: "❖1" },
          { value: "list", label: "List", glyph: "<svg/>", keys: "❖2" },
        ]}
        value="icons"
        onChange={() => {}}
      />
    </View>
  );
  const { at, root } = await nodeIds(tools, source, ["back:key", "more:key", "view:icons:key"]);
  expect(at()).toEqual([false, false, false]);
  source.set(true);
  await settle();
  // "…" has no key: nothing on it.
  expect(at()).toEqual([true, false, true]);
  source.set(false);
  await settle();
  expect(at()).toEqual([false, false, false]);
  root.unmount();
});

test("the channel's keys: the shell says ❖ is held and let go; a shell that goes lets go", () => {
  expect(parseShellMessage('{"type":"keys","shown":true}')).toEqual({ type: "keys", shown: true });
  expect(parseShellMessage('{"type":"keys","shown":"yes"}')).toBeNull();
  let handlers: MenuSocketHandlers | null = null;
  const client = new MenusClient({
    path: "/run/dashi-menus.sock",
    exists: () => true,
    connect: (_path, given) => {
      handlers = given;
      given.open({ write: (data) => data.byteLength, end() {} });
    },
  });
  client.publish([{ id: "file", items: [{ id: "new", label: "New Folder", shortcut: "⇧❖N" }] }]);
  const changes: boolean[] = [];
  client.keyLayer.subscribe(() => changes.push(client.keyLayer.shown()));
  const say = (line: string) => (handlers as MenuSocketHandlers | null)?.data(new TextEncoder().encode(`${line}\n`));
  say('{"type":"keys","shown":true}');
  expect(client.keyLayer.shown()).toBe(true);
  (handlers as MenuSocketHandlers | null)?.close();
  expect(changes).toEqual([true, false]);
  client.close();
});

test("the Dock's slots: ⌥❖1–⌥❖9 on the first nine, a raised keycap above the tile, and the keys press them", async () => {
  expect([0, 8, 9].map(slotKey)).toEqual(["⌥❖1", "⌥❖9", null]);
  const trees: string[] = [];
  const root = render(<DockIcon testID="dock-Files" label="Files" icon="/files.svg" running onPress={() => {}} keys="⌥❖1" />, {
    ...fake(),
    send: (tree) => void trees.push(tree),
  });
  await settle();
  // Above the tile, the side that faces the screen's middle: its foot 4 over the tile's top, never over the icon.
  const id = root.nodeId("dock-Files-key");
  expect(id).toBeDefined();
  const key = views(JSON.parse(trees.at(-1) ?? "{}") as Node).find((node) => node.props.id === id);
  expect(key?.props.top).toBe(-(KEYCAP.height + 4));
  root.unmount();
  const pressed: number[] = [];
  const off = dockKeys.onPress((slot) => pressed.push(slot));
  const actions = { dockSlot: (slot: number) => dockKeys.press(slot) } as unknown as Parameters<typeof runBinding>[3];
  await runBinding("dock-3", null, {} as Parameters<typeof runBinding>[2], { ...actions, hardware: { run: async () => false } });
  off();
  expect(pressed).toEqual([3]);
  // Bound before the reserved ⌥❖ chords, which would swallow them.
  const reserved = KEYMAP.rules.findIndex((rule) => rule.when === "super+alt+*");
  for (let slot = 1; slot <= 9; slot++) {
    const at = KEYMAP.rules.findIndex((rule) => rule.when === `super+alt+${slot}` && rule.bind === `dock-${slot}`);
    expect(at).toBeGreaterThanOrEqual(0);
    expect(at).toBeLessThan(reserved);
  }
});

test("a control's key hangs under it in the window's top layer, centred, its glyph in sight (D1222)", async () => {
  const source = held();
  const trees: string[] = [];
  const listeners: ((event: NativeEvent) => void)[] = [];
  // As AppWindow draws it: the window's content, then its top layer, in one root.
  const root = render(
    <View>
      <TooltipLayer>
        <KeyLayer source={source}>
          <ToolbarButton testID="back" glyph="<svg/>" tooltip="Back" keys="❖[" onPress={() => {}} />
        </KeyLayer>
      </TooltipLayer>
    </View>,
    { ...fake(), send: (tree) => void trees.push(tree), onEvent: (listener) => listeners.push(listener) },
  );
  await settle();
  source.set(true);
  await settle();
  // The control says where it is (its ruler, as big as it), and the key hangs under that.
  const place = root.nodeId("back:key:place");
  if (place === undefined) throw new Error("no ruler");
  const control = { x: 120, y: 10, width: 32, height: 28 };
  for (const listener of listeners) listener({ type: "resize", nodeId: place, bounds: control });
  await settle();
  const id = root.nodeId("back:key");
  expect(id).toBeDefined();
  const key = views(JSON.parse(trees.at(-1) ?? "{}") as Node).find((node) => node.props.id === id);
  expect(keyPlace(control)).toEqual({ left: 120 - KEY_OVER.reach, top: 10 + 28 + KEY_OVER.gap, width: 32 + 2 * KEY_OVER.reach });
  expect(key?.props).toMatchObject({ left: 108, top: 42, width: 56 });
  // Not over the button: its top is under the button's foot.
  expect(Number(key?.props.top)).toBeGreaterThan(control.y + control.height);
  source.set(false);
  await settle();
  expect(root.nodeId("back:key")).toBeUndefined();
  root.unmount();
});

test("outside a window's layer the key still hangs under its control, never over its glyph", async () => {
  const source = held();
  const trees: string[] = [];
  const root = render(
    <KeyLayer source={source}>
      <ToolbarButton testID="back" glyph="<svg/>" tooltip="Back" keys="❖[" onPress={() => {}} />
    </KeyLayer>,
    { ...fake(), send: (tree) => void trees.push(tree) },
  );
  source.set(true);
  await settle();
  const id = root.nodeId("back:key");
  expect(id).toBeDefined();
  const key = views(JSON.parse(trees.at(-1) ?? "{}") as Node).find((node) => node.props.id === id);
  expect(key?.props.bottom).toBe(-(KEYCAP.height + KEY_OVER.gap));
  expect(key?.props.top).toBeUndefined();
  root.unmount();
});

test("a segment's key hangs by its track's inset more, on one line with the buttons' keys (D1222)", async () => {
  const source = held();
  const trees: string[] = [];
  const listeners: ((event: NativeEvent) => void)[] = [];
  const root = render(
    <View>
      <TooltipLayer>
        <KeyLayer source={source}>
          <Segmented testID="view" options={[{ value: "icons", label: "Icons", glyph: "<svg/>", keys: "❖1" }]} value="icons" onChange={() => {}} />
        </KeyLayer>
      </TooltipLayer>
    </View>,
    { ...fake(), send: (tree) => void trees.push(tree), onEvent: (listener) => listeners.push(listener) },
  );
  source.set(true);
  await settle();
  const place = root.nodeId("view:icons:key:place");
  if (place === undefined) throw new Error("no ruler");
  // The segment: 3 inside its track's foot (the track's inset and edge).
  const segment = { x: 600, y: 13, width: 40, height: 20 };
  for (const listener of listeners) listener({ type: "resize", nodeId: place, bounds: segment });
  await settle();
  const id = root.nodeId("view:icons:key");
  const key = views(JSON.parse(trees.at(-1) ?? "{}") as Node).find((node) => node.props.id === id);
  const drop = SEGMENTED_WINDOW.inset + SEGMENTED_WINDOW.edge;
  expect(key?.props.top).toBe(keyPlace(segment, drop).top);
  expect(key?.props.top).toBe(segment.y + segment.height + KEY_OVER.gap + drop);
  root.unmount();
});
