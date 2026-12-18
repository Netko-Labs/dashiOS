import { expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Monitor, parseDisplays } from "@dashi/applet";
import { BUILT_IN } from "../src/control-center/devices.ts";
import { setScreenLevel } from "../src/control-center/lib/control-actions.ts";
import { type MonitorsApi, shadowMonitors } from "../src/hardware/index.ts";
import { readMachine } from "../src/shared/applet-store/machine.ts";
import { HardwareKeys } from "../src/system/keys.ts";
import { osdSurface } from "../src/system/lib/osd-panel.tsx";
import { MonitorLights } from "../src/system/monitor-lights.ts";
import { OsdController, type OsdState } from "../src/system/osd-state.ts";
import { settle } from "./support/time.ts";

/** What dashi-hardware's `Displays()` says of the recorded XG27JCEG (data/fixtures/xg27jceg). */
const DISPLAYS = JSON.stringify({
  displays: [
    {
      connector: "DP-2",
      card: "card1",
      make: "ASUS",
      model: "XG27JCEG",
      ddc: "ready",
      controls: { brightness: { value: 100, min: 0, max: 100 }, input: { value: 15, choices: [17, 18, 15, 26] } },
    },
    { connector: "HDMI-A-1", card: "card1", make: "DEL", model: null, ddc: "none", controls: {} },
  ],
});

/** A dashi-hardware that answers `DISPLAYS` and keeps what it was asked to set. */
function hardware(text = DISPLAYS) {
  const sets: [string, Record<string, number>][] = [];
  const listeners: ((monitors: Monitor[]) => void)[] = [];
  const api: MonitorsApi = {
    displays: async () => parseDisplays(text),
    setDisplay: async (connector, values) => {
      sets.push([connector, { ...values }]);
      return null;
    },
    onChanged: (listener) => {
      listeners.push(listener);
      return () => {};
    },
  };
  return { api, sets, listeners };
}

test("Displays() is parsed: the monitor, its controls as ranges or choices; anything else is refused", () => {
  const monitors = parseDisplays(DISPLAYS);
  expect(monitors?.map((monitor) => [monitor.connector, monitor.ddc])).toEqual([
    ["DP-2", "ready"],
    ["HDMI-A-1", "none"],
  ]);
  expect(monitors?.[0]?.controls.input).toEqual({ value: 15, choices: [17, 18, 15, 26] });
  expect(parseDisplays("not json")).toBeNull();
  expect(parseDisplays(JSON.stringify({ displays: "DP-2" }))).toBeNull();
  // A monitor that isn't one is left out, the rest kept.
  expect(parseDisplays(JSON.stringify({ displays: [{ connector: "../x" }] }))).toEqual([]);
});

test("only a monitor that answers and offers brightness can be dimmed; a key steps it a sixteenth, 0 its dimmest", async () => {
  const { api, sets } = hardware();
  const lights = new MonitorLights(api);
  lights.start();
  await settle();
  expect(lights.getSnapshot()).toEqual([{ connector: "DP-2", name: "ASUS XG27JCEG", level: 1, max: 100 }]);
  expect(await lights.step("DP-2", "down")).toBe(0.94);
  expect(await lights.step("HDMI-A-1", "down")).toBeNull();
  expect(await lights.step("eDP-1", "down")).toBeNull();
  lights.setLevel("DP-2", -1);
  expect(sets).toEqual([
    ["DP-2", { brightness: 94 }],
    ["DP-2", { brightness: 0 }],
  ]);
  expect(lights.lightOf("DP-2")?.level).toBe(0);
});

test("a development run reads the monitors and never writes them", async () => {
  const { api, sets } = hardware();
  const shadow = shadowMonitors(api);
  const monitor = await shadow.setDisplay("DP-2", { brightness: 30 });
  expect(sets).toEqual([]);
  expect(monitor?.controls.brightness).toEqual({ value: 30, min: 0, max: 100 });
  expect((await shadow.displays())?.[0]?.controls.brightness).toEqual({ value: 30, min: 0, max: 100 });
});

/** The brightness keys with the pointer on `screen`. */
function keys(screen: string, step: (connector: string) => number | null) {
  const shown: [OsdState, string | undefined][] = [];
  const asked: string[] = [];
  const hardwareKeys = new HardwareKeys({
    run: async (command) => {
      asked.push(command.join(" "));
      return "";
    },
    osd: { show: (state, output) => void shown.push([state, output]) },
    screen: async () => screen,
    monitors: { step: async (connector) => step(connector) },
    brightness: { hasBrightnessctl: false },
  });
  return { hardwareKeys, shown, asked };
}

test("the brightness keys dim the monitor the person is on, and show it there", async () => {
  const { hardwareKeys, shown, asked } = keys("DP-2", () => 0.5);
  await hardwareKeys.run("brightness-down");
  expect(shown).toEqual([[{ kind: "brightness", level: 0.5 }, "DP-2"]]);
  expect(asked).toEqual([]);
});

test("on a monitor Dashi can't dim, the keys dim the built-in screen as before", async () => {
  let fellBack = false;
  const { hardwareKeys, shown } = keys("HDMI-A-1", () => {
    fellBack = true;
    return null;
  });
  await hardwareKeys.run("brightness-up");
  expect(fellBack).toBe(true);
  // No backlight in this test: nothing to show.
  expect(shown).toEqual([]);
});

test("the on-screen display shows where the person is, and moves when a key is pressed on the other screen", async () => {
  const opened: (string | undefined)[] = [];
  let closed = 0;
  let where = "eDP-1";
  const osd = new OsdController(
    (_store, _onClosed, output) => {
      opened.push(output);
      return () => void closed++;
    },
    1500,
    async () => where,
  );
  osd.show({ kind: "volume", level: 0.5, muted: false });
  await settle();
  osd.show({ kind: "volume", level: 0.6, muted: false });
  await settle();
  where = "DP-2";
  osd.show({ kind: "volume", level: 0.7, muted: false });
  await settle();
  osd.show({ kind: "brightness", level: 0.2 }, "DP-2");
  expect(opened).toEqual(["eDP-1", "DP-2"]);
  expect(closed).toBe(1);
  osd.hide();
});

test("the small indicator sits above the capsule only on the capsule's screen; elsewhere the square", () => {
  expect(osdSurface({ top: 111, output: "eDP-1" }, "DP-2")).toMatchObject({ small: false, surface: { output: "DP-2" } });
  expect(osdSurface({ top: 111, output: "DP-2" }, "DP-2")).toMatchObject({ small: true, surface: { output: "DP-2" } });
  expect(osdSurface(null, "DP-2")).toMatchObject({ small: false, surface: { output: "DP-2" } });
});

test("Control Center's slider sets the built-in backlight or the monitor, by the screen's id", () => {
  const backlight: number[] = [];
  const monitors: [string, number][] = [];
  const actions = {
    devices: { setBrightnessLevel: (level: number) => void backlight.push(level) },
    screens: { setLevel: (connector: string, level: number) => void monitors.push([connector, level]) },
  } as unknown as Parameters<typeof setScreenLevel>[0];
  setScreenLevel(actions, BUILT_IN.id, 0.3);
  setScreenLevel(actions, "DP-2", 0.6);
  expect(backlight).toEqual([0.3]);
  expect(monitors).toEqual([["DP-2", 0.6]]);
});

test("Software knows the monitors' makes, once each, for an applet's when.monitor", async () => {
  const dmi = mkdtempSync(join(tmpdir(), "dmi-"));
  const displays = { displays: [{ make: "ASUS" }, { make: "ASUS" }, { make: "DEL", ddc: "none" }] };
  const none = async (): Promise<unknown> => null;
  const shown = async (): Promise<unknown> => displays;
  expect((await readMachine(dmi, none, shown)).monitors).toEqual(["ASUS", "DEL"]);
  expect(await readMachine(dmi, none, none)).not.toHaveProperty("monitors");
});
