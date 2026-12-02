/**
 * Keep Awake's Control Center page as caffeine/control-center.png draws it (D1002): the head with its switch, what it
 * is doing beside its disc (green on, a well off), the lengths as radios in a card with the chosen one in the accent,
 * the lid row with the guards' line on battery, the apps with Allow Sleep in the accent's ink, and Keep Awake
 * Settings… as one small Button in the middle of the foot.
 */

import { expect, test } from "bun:test";
import { Appearance, DARK_CONTROLS, darkColors, Frosted, GLASS, glassFill, LIGHT_CONTROLS, lightColors, ON_COLOUR, toneOf } from "@dashi/ui";
import { type NativeTransport, render, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { KeepAwakePage } from "../src/keepawake/page.tsx";
import { KEEP_AWAKE_DEFAULTS } from "../src/keepawake/settings.ts";
import type { KeepAwakeSnapshot, KeepAwakeSource } from "../src/keepawake/types.ts";
import { statusWords } from "../src/keepawake/words.ts";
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

test("its status: the disc green under a white bean when on, a well when off; the time left and until when", async () => {
  for (const dark of [false, true]) {
    const on = await drawn(page(true, dark));
    const disc = on.find("keep-awake-page-status-disc");
    expect([dark, disc?.props?.background, nodes(disc).find((each) => each.props?.markup)?.props?.color]).toEqual([
      dark,
      toneOf("green", dark).tile,
      ON_COLOUR,
    ]);
    expect(texts(on.find("keep-awake-page-status"))[0]).toBe("2 h 00 min left");
    on.unmount();
    const off = await drawn(page(false, dark));
    expect(off.find("keep-awake-page-status-disc")?.props?.background).toBe((dark ? DARK_CONTROLS : LIGHT_CONTROLS).well);
    expect(texts(off.find("keep-awake-page-status"))).toEqual(["Off", "Firefox keeps it awake"]);
    off.unmount();
  }
});

test("the lengths are radios in a card: the chosen one filled with the accent, its words SemiBold", async () => {
  const shown = await drawn(page(true, false));
  const chosen = shown.find("keep-awake-page-length:two-hours");
  expect(nodes(chosen).some((each) => each.props?.background === lightColors.primary)).toBe(true);
  expect(nodes(chosen).some((each) => each.props?.weight === "semibold")).toBe(true);
  expect(nodes(shown.find("keep-awake-page-length:hour")).some((each) => each.props?.background === lightColors.primary)).toBe(false);
  expect(texts(chosen)).toContain("For 2 hours");
  shown.unmount();
});

test("the lid row says the guards' line on battery; Allow Sleep is the accent's ink; the foot is Keep Awake Settings…", async () => {
  for (const dark of [false, true]) {
    const shown = await drawn(page(true, dark));
    expect(texts(shown.find("keep-awake-page-lid-note"))).toEqual(["On battery it sleeps after 2 h shut, or at 10 %"]);
    const allow = nodes(shown.find("keep-awake-page-allow-sleep")).find((each) => each.children?.includes("Allow Sleep"));
    expect([dark, allow?.props?.color]).toEqual([dark, (dark ? darkColors : lightColors).accentInk]);
    expect(texts(shown.find("keep-awake-page-app:Firefox"))).toEqual(["Firefox", " · Playing video"]);
    expect(texts(shown.find("keep-awake-page-settings"))).toEqual(["Keep Awake Settings…"]);
    shown.unmount();
  }
});

test("statusWords says what it does and until when, in the mockup's words", () => {
  const time = (at: number) => (at === 7_200_000 ? "11:05 AM" : "?");
  const on = (until: KeepAwakeSnapshot["until"], by: KeepAwakeSnapshot["by"] = null) => ({ on: true, until, by });
  expect(statusWords(on({ kind: "time", at: 7_200_000, length: "two-hours" }), 2_160_000, [], time)).toEqual({
    title: "1 h 24 min left",
    line: "Until 11:05 AM · the screen stays on",
  });
  expect(statusWords(on({ kind: "off" }), 0, [], time)).toEqual({ title: "On", line: "Until you turn it off · the screen stays on" });
  expect(statusWords(on({ kind: "runs", runs: [{ id: "run-1", name: "Claude Code", where: "lisbon" }] }), 0, [], time).line).toBe(
    "Until Claude Code finishes · the screen stays on",
  );
  expect(statusWords({ on: false, until: null, by: null }, 0, [], time)).toEqual({ title: "Off", line: "Your computer sleeps as you set" });
  expect(statusWords({ on: false, until: null, by: null }, 0, ["Firefox", "Steam"], time).line).toBe("2 apps keep it awake");
});

test("on glass by night its cards take half the fill, so Allow Sleep's accent holds 4.5:1 (D1011); by day, a tile's ground", async () => {
  const onGlass = (dark: boolean) => (
    <Appearance dark={dark}>
      <Frosted level="regular">{page(true, dark)}</Frosted>
    </Appearance>
  );
  const night = await drawn(onGlass(true));
  expect(night.find("keep-awake-page-apps")?.props?.background).toBe(glassFill(true, -GLASS.fill.dark / 2));
  night.unmount();
  const day = await drawn(onGlass(false));
  expect(day.find("keep-awake-page-apps")?.props?.background).toBe(glassFill(false));
  day.unmount();
  // Off glass (the page in Settings) the card keeps the tile's ground.
  const settings = await drawn(page(true, true));
  expect(settings.find("keep-awake-page-apps")?.props?.background).toBe(DARK_CONTROLS.off);
  settings.unmount();
});
