/**
 * Hold ❖ for the key layer (D1134): a control with a key wears it, a raised keycap over it, only while the shell says
 * ❖ is held (the menus channel's `keys`), nothing at rest; the Dock's first nine apps wear ⌥❖1–⌥❖9 and those keys press
 * them from anywhere; holding ❖ no longer opens the shortcut sheet, which stays in Help.
 */

import { expect, test } from "bun:test";
import { KeyLayer, type KeyLayerSource, Segmented, ToolbarButton } from "@dashi/ui";
import { type NativeTransport, render, View } from "@mirinjs/metal";
import type { ReactElement } from "react";
import { type MenuSocketHandlers, MenusClient } from "../apps/kit/menus.ts";
import { dockKeys, slotKey } from "../src/dock/keys.ts";
import { DockIcon } from "../src/dock/lib/icon.tsx";
import { KEYMAP } from "../src/keymap/keymap.ts";
import { parseShellMessage } from "../src/shared/app-menus/protocol.ts";
import { runBinding } from "../src/shortcuts.ts";
import { settle } from "./support/time.ts";

const fake = (): NativeTransport => ({ send() {}, onEvent() {}, onClose() {}, simulate() {}, close() {} });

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

test("the Dock's slots: ⌥❖1–⌥❖9 on the first nine, a raised keycap over the tile, and the keys press them", async () => {
  expect([0, 8, 9].map(slotKey)).toEqual(["⌥❖1", "⌥❖9", null]);
  const root = render(<DockIcon testID="dock-Files" label="Files" icon="/files.svg" running onPress={() => {}} keys="⌥❖1" />, fake());
  await settle();
  expect(root.nodeId("dock-Files-key")).toBeDefined();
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
