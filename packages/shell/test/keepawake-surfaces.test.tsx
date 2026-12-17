/**
 * Keep Awake's surfaces: the bar's bean in its states (keepawake/bar-item.tsx
 * and menubar's slot), its menu (keepawake/panel.tsx) drawn and pressed,
 * Control Center's tile and where it sits beside Power, and the launcher's
 * commands.
 */

import { describe, expect, test } from "bun:test";
import { type NativeEvent, type NativeTransport, render } from "@mirinjs/metal";
import { type ControlSnapshot, DEFAULT_LAYOUT, tileState } from "../src/control-center/catalog.ts";
import { KNOWN_BEFORE_0_10, pack, withNewTiles } from "../src/control-center/layout.ts";
import { keepAwakeActions } from "../src/keepawake/actions.ts";
import { KeepAwakeGlyphs } from "../src/keepawake/bar-item.tsx";
import { KeepAwakePanel } from "../src/keepawake/panel.tsx";
import { KEEP_AWAKE_DEFAULTS } from "../src/keepawake/settings.ts";
import type { KeepAwakeActions, KeepAwakeSnapshot, KeepAwakeSource } from "../src/keepawake/types.ts";
import { GOES } from "../src/menubar/lib/menubar-fit.ts";
import { keepAwakeSlot } from "../src/menubar/lib/menubar-keep-awake.tsx";
import { fakeClock, settle } from "./support/time.ts";

const NOW = Date.now();

const snapshot = (part: Partial<KeepAwakeSnapshot>): KeepAwakeSnapshot => ({
  on: false,
  until: null,
  by: null,
  settings: KEEP_AWAKE_DEFAULTS,
  lid: { present: true, closed: false, monitor: false, held: false, refused: false, dark: false },
  onBattery: false,
  runs: [],
  downloads: [],
  ...part,
});

function mount(node: Parameters<typeof render>[0]) {
  const listeners: ((event: NativeEvent) => void)[] = [];
  const transport: NativeTransport = { send() {}, onEvent: (listener) => listeners.push(listener), onClose() {}, simulate() {}, close() {} };
  const root = render(node, transport);
  const emit = (event: NativeEvent) => {
    for (const listener of listeners) listener(event);
  };
  return { root, emit };
}

describe("the bar", () => {
  test("off: the quiet bean alone; on for a time with the lid option: the solid bean, the laptop, the time left", async () => {
    const off = mount(<KeepAwakeGlyphs snapshot={snapshot({})} />);
    await settle();
    expect(["keep-awake-bowl", "keep-awake-bowl-on", "keep-awake-laptop", "keep-awake-time"].map((id) => off.root.nodeId(id) !== undefined)).toEqual([
      true,
      false,
      false,
      false,
    ]);
    const on = mount(
      <KeepAwakeGlyphs
        snapshot={snapshot({ on: true, until: { kind: "time", at: NOW + 84 * 60_000, length: "two-hours" }, settings: { ...KEEP_AWAKE_DEFAULTS, lid: true } })}
      />,
    );
    await settle();
    expect(["keep-awake-bowl", "keep-awake-bowl-on", "keep-awake-laptop", "keep-awake-time"].map((id) => on.root.nodeId(id) !== undefined)).toEqual([
      false,
      true,
      true,
      true,
    ]);
  });

  test("its slot: always there by default, only while on with While on; the quiet bean goes into … first, the bean on last", () => {
    const open = () => {};
    expect(keepAwakeSlot(null, null, NOW, open, false)).toEqual([]);
    const [quiet] = keepAwakeSlot(snapshot({}), null, NOW, open, true);
    expect([quiet?.key, quiet?.goes, quiet?.label]).toEqual(["keep-awake", GOES.keepAwakeOff, "Keep Awake, off"]);
    expect(keepAwakeSlot(snapshot({ settings: { ...KEEP_AWAKE_DEFAULTS, bar: "while-on" } }), null, NOW, open, false)).toEqual([]);
    const [awake] = keepAwakeSlot(
      snapshot({ on: true, until: { kind: "off" }, settings: { ...KEEP_AWAKE_DEFAULTS, bar: "while-on" } }),
      null,
      NOW,
      open,
      false,
    );
    expect([awake?.goes, GOES.keepAwakeOff < GOES.sound, GOES.keepAwakeOn > GOES.dnd]).toEqual([GOES.keepAwakeOn, true, true]);
  });
});

test("the bar's time changes the moment the time left crosses a minute, never on its own minute clock", async () => {
  const clock = fakeClock();
  try {
    let frame = "";
    const listeners: ((event: NativeEvent) => void)[] = [];
    const transport: NativeTransport = {
      send: (sent) => void (frame = sent),
      onEvent: (listener) => listeners.push(listener),
      onClose() {},
      simulate() {},
      close() {},
    };
    // 83 min 40 s left reads "1 h 24 min" (up to the next minute) until 83 min are left, 40 s on.
    const at = clock.now() + 83 * 60_000 + 40_000;
    render(<KeepAwakeGlyphs snapshot={snapshot({ on: true, until: { kind: "time", at, length: "two-hours" } })} />, transport);
    await settle();
    expect(frame.includes("1 h 24 min")).toBe(true);
    await clock.advance(39_000);
    expect(frame.includes("1 h 24 min")).toBe(true);
    await clock.advance(1_100);
    expect(frame.includes("1 h 23 min")).toBe(true);
  } finally {
    clock.restore();
  }
});

describe("its menu", () => {
  test("on for two hours with the lid option, on battery, an agent's run and two apps: every part the design draws", async () => {
    const done: string[] = [];
    const actions: KeepAwakeActions = {
      turnOn: (until) => done.push(`on:${until?.kind ?? "default"}`),
      turnOff: () => done.push("off"),
      setLid: (on) => done.push(`lid:${on}`),
      allowSleep: () => done.push("allow-sleep"),
      settings: () => done.push("settings"),
    };
    let closed = 0;
    let escaped = 0;
    const { root, emit } = mount(
      <KeepAwakePanel
        snapshot={snapshot({
          on: true,
          until: { kind: "time", at: NOW + 84 * 60_000, length: "two-hours" },
          settings: { ...KEEP_AWAKE_DEFAULTS, lid: true },
          lid: { present: true, closed: false, monitor: false, held: true, refused: false, dark: false },
          onBattery: true,
          runs: [{ id: "agent:4", name: "Claude Code", where: "lisbon" }],
        })}
        apps={[
          { name: "Firefox", reason: "Playing video", icon: null },
          { name: "Steam", reason: "Downloading", icon: null },
        ]}
        actions={actions}
        right={1200}
        onClose={() => closed++}
        onEscape={() => escaped++}
      />,
    );
    await settle();
    const present = [
      "keep-awake-header",
      "keep-awake-disc-on",
      "keep-awake-switch",
      "keep-awake-length:hour",
      "keep-awake-length:two-hours",
      "keep-awake-length:two-hours:detail",
      "keep-awake-length:until-off",
      "keep-awake-length:runs",
      "keep-awake-length:runs:detail",
      "keep-awake-lid",
      "keep-awake-lid-switch",
      "keep-awake-battery-line",
      "keep-awake-app:Firefox",
      "keep-awake-app:Steam",
      "keep-awake-allow-sleep",
      "keep-awake-settings",
    ];
    expect(present.filter((id) => root.nodeId(id) === undefined)).toEqual([]);
    expect(root.nodeId("keep-awake-length:downloads")).toBeUndefined();
    emit({ type: "press", nodeId: root.nodeId("keep-awake-length:runs") ?? "" });
    emit({ type: "press", nodeId: root.nodeId("keep-awake-allow-sleep") ?? "" });
    await settle();
    expect([done, closed]).toEqual([["on:runs", "allow-sleep"], 2]);
    emit({
      type: "windowkey",
      nodeId: root.nodeId("keep-awake-panel") ?? "",
      key: "escape",
      ctrl: false,
      alt: false,
      shift: false,
      meta: false,
      repeat: false,
    });
    await settle();
    expect(escaped).toBe(1);
  });

  test("off on a desktop: no lid row, no apps; the rows turn it on", async () => {
    const { root } = mount(
      <KeepAwakePanel
        snapshot={snapshot({ lid: { present: false, closed: false, monitor: false, held: false, refused: false, dark: false } })}
        apps={[]}
        actions={{ turnOn() {}, turnOff() {}, setLid() {}, allowSleep() {}, settings() {} }}
        right={1200}
        onClose={() => {}}
        onEscape={() => {}}
      />,
    );
    await settle();
    expect(["keep-awake-disc", "keep-awake-lid", "keep-awake-allow-sleep", "keep-awake-length:hour"].map((id) => root.nodeId(id) !== undefined)).toEqual([
      true,
      false,
      false,
      true,
    ]);
  });
});

describe("Control Center", () => {
  const machine = (keepAwake: ControlSnapshot["keepAwake"]): ControlSnapshot => ({
    wifi: true,
    network: null,
    bluetooth: true,
    bluetoothDevice: null,
    brightness: 0.5,
    volume: { level: 0.5, muted: false },
    dnd: false,
    dark: false,
    night: false,
    power: { choice: "automatic", mode: "balanced" },
    light: null,
    graphics: null,
    battery: null,
    hotspot: null,
    mirroring: null,
    playing: null,
    keepAwake,
  });

  test("the tile: off, on, the time left, the laptop leading its line with the lid option", () => {
    expect(tileState("keepawake", machine(null))).toBeNull();
    expect(tileState("keepawake", machine({ on: false, detail: "Off · Firefox", lid: false }))).toMatchObject({
      title: "Keep Awake",
      detail: "Off · Firefox",
      on: false,
    });
    const on = tileState("keepawake", machine({ on: true, detail: "On · 1 h 24 min", lid: true }));
    expect([on?.on, on?.detail, on?.detailGlyph !== undefined]).toEqual([true, "On · 1 h 24 min", true]);
  });

  test("beside Power in the default layout, and a layout saved before it gains it there, once", () => {
    const ids = DEFAULT_LAYOUT.map((tile) => tile.id);
    expect(ids.indexOf("keepawake")).toBe(ids.indexOf("power") + 1);
    const placed = pack(DEFAULT_LAYOUT.filter((tile) => tile.id !== "ethernet" && tile.id !== "keyboard"));
    const row = (id: string) => placed.find((tile) => tile.id === id)?.row;
    expect(row("keepawake")).toBe(row("power"));
    const saved = DEFAULT_LAYOUT.filter((tile) => tile.id !== "keepawake");
    const known = new Set([...KNOWN_BEFORE_0_10, "nowplaying"]);
    const gained = withNewTiles(saved, known, DEFAULT_LAYOUT).map((tile) => tile.id);
    expect(gained.indexOf("keepawake")).toBe(gained.indexOf("power") + 1);
  });
});

test("the launcher's commands: on as set, for an hour, off", async () => {
  const done: string[] = [];
  let on = false;
  const source: KeepAwakeSource = {
    subscribe: () => () => {},
    getSnapshot: () => snapshot({ on }),
    apps: () => [],
    refresh() {},
    actions: {
      turnOn: (until) => {
        on = true;
        done.push(until?.kind ?? "as set");
      },
      turnOff: () => {
        on = false;
        done.push("off");
      },
      setLid() {},
      allowSleep() {},
      settings() {},
    },
  };
  const actions = keepAwakeActions(source);
  expect(actions.map((action) => [action.address, action.title])).toEqual([
    ["dashi://keep-awake/on", "Keep Awake"],
    ["dashi://keep-awake/hour", "Keep Awake for an Hour"],
    ["dashi://keep-awake/off", "Turn Off Keep Awake"],
  ]);
  expect(actions.every((action) => action.who === "person" && action.keywords.en?.includes("caffeine"))).toBe(true);
  for (const action of actions) {
    const checked = action.check({});
    if (checked.ok) await checked.run({ window: null } as never);
  }
  expect(done).toEqual(["as set", "time", "off"]);
});
