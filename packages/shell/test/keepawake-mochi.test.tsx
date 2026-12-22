/**
 * Keep Awake in Mochi (decisions.md D915, D916, D918; its sign is Dashi's bowl since D1191): its menu's disc is the
 * bowl's rosewater, its deep tone, under a white bowl while on, as Control Center's knob, and the quiet knob while
 * off; its Settings row's knob is the steaming bowl, white on the pane's green, on or off. By night nothing on a
 * colour is dark: never black on colour (CO-14). In the bar the bowl sits just left of Wi-Fi, in Mochi's order.
 */

import { expect, test } from "bun:test";
import { Appearance, DARK_CONTROLS, LIGHT_CONTROLS, lightColors, ON_COLOUR, TYPE, toneOf } from "@dashios/ui";
import { type NativeTransport, render } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { bowlGlyph } from "../src/keepawake/glyphs.ts";
import { KeepAwakePanel } from "../src/keepawake/panel.tsx";
import { KEEP_AWAKE_DEFAULTS } from "../src/keepawake/settings.ts";
import type { KeepAwakeSnapshot, KeepAwakeSource } from "../src/keepawake/types.ts";
import { keepAwakeSlot } from "../src/menubar/lib/menubar-keep-awake.tsx";
import { systemSlots } from "../src/menubar/lib/menubar-slots.tsx";
import { KeepAwakeGroup } from "../src/settings-app/lib/panes/battery-keep-awake.tsx";
import { settle } from "./support/time.ts";

interface Node {
  type: string;
  props?: { id?: string; background?: string; color?: string; markup?: string };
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

/** Every node under `tree`, itself first. */
function nodes(tree: unknown): Node[] {
  return isNode(tree) ? [tree, ...(tree.children ?? []).flatMap(nodes)] : [];
}

const snapshot = (on: boolean): KeepAwakeSnapshot => ({
  on,
  until: on ? { kind: "off" } : null,
  by: null,
  settings: KEEP_AWAKE_DEFAULTS,
  lid: { present: true, closed: false, monitor: false, held: false, refused: false, dark: false },
  onBattery: false,
  runs: [],
  downloads: [],
});

const ACTIONS = { turnOn() {}, turnOff() {}, setLid() {}, allowSleep() {}, settings() {} };

/** The last frame `node` sent, and a way to find a part of it by its test id. */
async function drawn(node: ReactNode): Promise<{ find: (testID: string) => Node | null; unmount: () => void }> {
  let last = "";
  const transport: NativeTransport = { send: (tree) => void (last = tree), onEvent() {}, onClose() {}, simulate() {}, close() {} };
  const root = render(node, transport);
  await settle();
  return { find: (testID) => byId(JSON.parse(last), root.nodeId(testID) ?? ""), unmount: () => root.unmount() };
}

const menu = (on: boolean, dark: boolean) => (
  <Appearance dark={dark}>
    <KeepAwakePanel snapshot={snapshot(on)} apps={[]} actions={ACTIONS} right={1200} onClose={() => {}} onEscape={() => {}} />
  </Appearance>
);

/** The colour the bowl on a disc is drawn in. */
const beanInk = (disc: Node | null): string | undefined => nodes(disc).find((each) => each.props?.markup !== undefined)?.props?.color;

test("the menu's disc: on, the bowl's rosewater (its deep tone) under a white bowl, by day and by night; off, the quiet knob", async () => {
  for (const dark of [false, true]) {
    const on = await drawn(menu(true, dark));
    const disc = on.find("keep-awake-disc-on");
    expect([dark, disc?.props?.background, beanInk(disc)]).toEqual([dark, toneOf("rosewater", dark).fill, ON_COLOUR]);
    on.unmount();
    const off = await drawn(menu(false, dark));
    const quiet = off.find("keep-awake-disc");
    const controls = dark ? DARK_CONTROLS : LIGHT_CONTROLS;
    // The caffeine frames' quiet disc: a well, the text at 8 % by day and white at 12 % by night (D1000).
    expect([dark, quiet?.props?.background, beanInk(quiet)]).toEqual([dark, controls.well, controls.offInk]);
    off.unmount();
  }
});

test("Settings' Keep Awake row: its knob is the steaming bowl, white on the pane's green, on or off, in both modes", async () => {
  for (const dark of [false, true]) {
    for (const on of [true, false]) {
      const shown = snapshot(on);
      const source: KeepAwakeSource = {
        subscribe: () => () => {},
        getSnapshot: () => shown,
        apps: () => [],
        refresh() {},
        actions: ACTIONS,
      };
      const group = await drawn(
        <Appearance dark={dark}>
          <KeepAwakeGroup source={source} />
        </Appearance>,
      );
      const knob = nodes(group.find("keep-awake-row")).find((each) => each.props?.background === toneOf("green", dark).tile);
      expect([dark, on, knob !== undefined, nodes(knob).find((each) => each.props?.markup === bowlGlyph(true))?.props?.color]).toEqual([
        dark,
        on,
        true,
        ON_COLOUR,
      ]);
      group.unmount();
    }
  }
});

test("the bar in Mochi's order: the bean just left of Wi-Fi, then the battery, Sound, the moon, Control Center, the clock", () => {
  const on = { battery: () => {}, controlCenter: () => {}, wifi: () => {}, sound: () => {}, clock: () => {} };
  const own = systemSlots({
    battery: { percent: 64, state: "discharging" },
    network: { kind: "wifi", ssid: "Home", signal: 80, bars: 3 },
    volume: { level: 0.4, muted: false },
    batteryPercent: false,
    sound: true,
    dnd: true,
    popover: null,
    clock: "9:41 AM",
    colors: lightColors,
    scale: { type: TYPE, at: (px) => px },
    on,
  });
  const bean = keepAwakeSlot(snapshot(false), null, Date.now(), () => {}, false);
  expect([...bean, ...own].map((slot) => slot.key)).toEqual(["keep-awake", "network", "battery", "sound", "dnd", "control-center", "clock"]);
});
