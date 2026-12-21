/**
 * Keep Awake's group in Settings › Battery & power (settings-app/lib/panes/battery-keep-awake.tsx): its address
 * ("Keep Awake Settings…", a search for it) is one Spot around the whole group, so the page scrolls to the group
 * and lights its card once, not only the switch's row at the window's foot.
 */

import { expect, test } from "bun:test";
import { LIGHT_CONTROLS } from "@dashios/ui";
import { type NativeTransport, render } from "@mirinjs/metal";
import { KEEP_AWAKE_DEFAULTS } from "../src/keepawake/settings.ts";
import type { KeepAwakeSnapshot, KeepAwakeSource } from "../src/keepawake/types.ts";
import { KeepAwakeGroup } from "../src/settings-app/lib/panes/battery-keep-awake.tsx";
import { RowFocus, SpotContext } from "../src/settings-app/spot.tsx";
import { settle } from "./support/time.ts";

interface Node {
  type: string;
  props?: { id?: string; background?: string };
  children?: unknown[];
}

const isNode = (value: unknown): value is Node => typeof value === "object" && value !== null && "type" in value;

function byId(tree: unknown, id: string): Node | null {
  if (!isNode(tree)) return null;
  if (tree.props?.id === id) return tree;
  for (const child of tree.children ?? []) {
    const found = byId(child, id);
    if (found) return found;
  }
  return null;
}

function grounds(tree: unknown): string[] {
  if (!isNode(tree)) return [];
  return [...(tree.props?.background ? [tree.props.background] : []), ...(tree.children ?? []).flatMap(grounds)];
}

const SNAPSHOT: KeepAwakeSnapshot = {
  on: true,
  until: { kind: "off" },
  by: null,
  settings: KEEP_AWAKE_DEFAULTS,
  lid: { present: true, closed: false, monitor: false, held: false, refused: false, dark: false },
  onBattery: false,
  runs: [],
  downloads: [],
};

const SOURCE: KeepAwakeSource = {
  subscribe: () => () => {},
  getSnapshot: () => SNAPSHOT,
  apps: () => [],
  refresh() {},
  actions: { turnOn() {}, turnOff() {}, setLid() {}, allowSleep() {}, settings() {} },
};

test("Keep Awake's address lights its whole group once: one Spot around the card, none on the switch's row", async () => {
  let last = "";
  const transport: NativeTransport = { send: (tree) => void (last = tree), onEvent() {}, onClose() {}, simulate() {}, close() {} };
  const focus = new RowFocus();
  const root = render(
    <SpotContext.Provider value={{ focus }}>
      <KeepAwakeGroup source={SOURCE} />
    </SpotContext.Provider>,
    transport,
  );
  await settle();
  const node = (testID: string): Node | null => byId(JSON.parse(last), root.nodeId(testID) ?? "");
  const wash = LIGHT_CONTROLS.lit;
  expect(node("keep-awake-row")).not.toBeNull();
  expect(grounds(node("spot:keep-awake"))).not.toContain(wash);

  focus.request("battery", "keep-awake");
  await settle();
  // The card is lit, once: the Spot paints nothing itself, and the switch's row has no Spot of its own to light.
  expect(node("spot:keep-awake")?.props?.background).toBeUndefined();
  expect(grounds(node("keep-awake-group"))).toContain(wash);
  expect(grounds(node("spot:keep-awake")).filter((color) => color === wash)).toHaveLength(1);
  root.unmount();
});
