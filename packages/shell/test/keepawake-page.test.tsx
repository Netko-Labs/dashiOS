/**
 * Keep Awake's Control Center page is its menu (M5, D1190): the head (back, the name over what it is doing, the
 * switch), the lengths as the menu's rows with a hanging tick at the page's pitch, the lid row with the guards' line
 * on battery, the apps with Allow Sleep, and Keep Awake Settings… as the last row; no cards and no slabs of colour.
 */

import { expect, test } from "bun:test";
import { Appearance, CHECK, lightColors } from "@dashi/ui";
import { type NativeTransport, render, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { KEEP_AWAKE_PAGE, KeepAwakePage } from "../src/keepawake/page.tsx";
import { KEEP_AWAKE_DEFAULTS } from "../src/keepawake/settings.ts";
import type { KeepAwakeSnapshot, KeepAwakeSource } from "../src/keepawake/types.ts";
import { settle } from "./support/time.ts";

interface Node {
  type: string;
  props?: { id?: string; background?: string; color?: string; markup?: string; weight?: string; height?: number };
  children?: unknown[];
}

const isNode = (value: unknown): value is Node => typeof value === "object" && value !== null && "type" in value;
const nodes = (tree: unknown): Node[] => (isNode(tree) ? [tree, ...(tree.children ?? []).flatMap(nodes)] : []);
const texts = (tree: unknown): string[] => (isNode(tree) ? (tree.children ?? []).flatMap((child) => (typeof child === "string" ? [child] : texts(child))) : []);

const HOUR = 3_600_000;

const snapshot = (on: boolean, now: number): KeepAwakeSnapshot => ({
  on,
  until: on ? { kind: "time", at: now + 2 * HOUR, length: "two-hours" } : null,
  by: null,
  settings: { ...KEEP_AWAKE_DEFAULTS, lid: true },
  lid: { present: true, closed: false, monitor: false, held: false, refused: false, dark: false },
  onBattery: true,
  runs: [],
  downloads: [],
});

const ACTIONS = { turnOn() {}, turnOff() {}, setLid() {}, allowSleep() {}, settings() {} };

async function drawn(node: ReactNode): Promise<{ find: (testID: string) => Node | null; unmount: () => void }> {
  let last = "";
  const transport: NativeTransport = { send: (tree) => void (last = tree), onEvent() {}, onClose() {}, simulate() {}, close() {} };
  const root = render(node, transport);
  await settle();
  const find = (testID: string): Node | null => nodes(JSON.parse(last)).find((each) => each.props?.id === (root.nodeId(testID) ?? "")) ?? null;
  return { find, unmount: () => root.unmount() };
}

function page(on: boolean, dark: boolean) {
  const shown = snapshot(on, Date.now());
  const source: KeepAwakeSource = {
    subscribe: () => () => {},
    getSnapshot: () => shown,
    apps: () => [{ name: "Firefox", reason: "Playing video", icon: null }],
    refresh() {},
    actions: ACTIONS,
  };
  return (
    <Appearance dark={dark}>
      <View>
        <KeepAwakePage source={source} onBack={() => {}} />
      </View>
    </Appearance>
  );
}

test("its head is the menu's: back, the name over what it is doing, the switch; no status disc", async () => {
  const shown = await drawn(page(true, false));
  expect(texts(shown.find("keep-awake-page-header"))).toEqual(["Keep Awake", "On · 2 h 00 min left"]);
  expect(shown.find("keep-awake-page-back")).not.toBeNull();
  expect(shown.find("keep-awake-page-switch")).not.toBeNull();
  expect(shown.find("keep-awake-page-status")).toBeNull();
  shown.unmount();
});

test("the lengths are the menu's rows at the page's pitch: the chosen one ticked, its time at the right, nothing filled", async () => {
  const shown = await drawn(page(true, false));
  const chosen = shown.find("keep-awake-page-length:two-hours");
  expect(chosen?.props?.height).toBe(KEEP_AWAKE_PAGE.row);
  expect(nodes(chosen).some((each) => each.props?.markup === CHECK)).toBe(true);
  expect(texts(chosen)).toEqual(["For 2 hours", expect.stringMatching(/^until /)]);
  expect(nodes(shown.find("keep-awake-page-length:hour")).some((each) => each.props?.markup === CHECK)).toBe(false);
  // No slab of the accent at rest: a row is lit only under the pointer (the switches are the page's one colour).
  for (const id of ["hour", "two-hours", "until-off"]) expect(shown.find(`keep-awake-page-length:${id}`)?.props?.background).not.toBe(lightColors.selection);
  shown.unmount();
});

test("the lid row says the guards' line on battery; the apps, Allow Sleep and Keep Awake Settings… are rows", async () => {
  for (const dark of [false, true]) {
    const shown = await drawn(page(true, dark));
    expect(texts(shown.find("keep-awake-page-battery-line"))).toEqual(["On battery it sleeps after 2 h shut, or at 10 %"]);
    expect(texts(shown.find("keep-awake-page-app:Firefox"))).toEqual(["Firefox", " · Playing video"]);
    expect(texts(shown.find("keep-awake-page-allow-sleep"))).toEqual(["Allow Sleep"]);
    expect(texts(shown.find("keep-awake-page-settings"))).toEqual(["Keep Awake Settings…"]);
    expect(shown.find("keep-awake-page-settings")?.props?.height).toBe(KEEP_AWAKE_PAGE.row);
    shown.unmount();
  }
});
