import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { outputsOf } from "../src/compositor/outputs.ts";
import { monitorsOf } from "../src/display-config/monitors.ts";
import { followSoftwareBrightness } from "../src/display-config/software-brightness.ts";
import { readSettings } from "../src/settings-app/sections.ts";
import { SettingsStore } from "../src/settings-app/store.ts";
import { fakeCompositor, listening } from "./support/compositor.ts";

const dir = mkdtempSync(join(tmpdir(), "dashi-panel-gain-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const idle = () => new Promise<void>((resolve) => setImmediate(resolve));
const mode = { width: 2880, height: 1800, refreshMhz: 120000 };
const panel = { name: "eDP-1", mode, gammaSupported: true };
const external = { name: "DP-2", mode, gammaSupported: true };
const local = (level: number) => ({ output: "eDP-1", red: level, green: level, blue: level });

test("extra brightness is per connector, validated and removed at 100% without losing the display settings", () => {
  const path = join(dir, "settings.json");
  const original = { displays: { "eDP-1": { scale: 1.75, refresh: "fixed" }, "DP-2": { scale: 1 } }, nightShift: { kelvin: 3600 } };
  writeFileSync(path, JSON.stringify(original));
  const settings = new SettingsStore(path);
  settings.setSoftwareBrightness(panel.name, 25);
  expect(new SettingsStore(path).getSnapshot().data.displays[panel.name]).toEqual({ scale: 1.75, refresh: "fixed", softwareBrightness: 25 });
  for (const value of [0, -1, 24, 40.5, Number.NaN, Number.POSITIVE_INFINITY, 101]) {
    expect(() => settings.setSoftwareBrightness(panel.name, value)).toThrow();
    expect(readSettings({ displays: { "eDP-1": { softwareBrightness: value } } }).displays).toEqual({});
  }
  expect(() => settings.setSoftwareBrightness(external.name, 60)).toThrow();
  expect(readSettings({ displays: { "DP-2": { softwareBrightness: 60 }, "eDP-1": { softwareBrightness: 100 } } }).displays).toEqual({});
  settings.setSoftwareBrightness(panel.name, 100);
  expect(JSON.parse(readFileSync(path, "utf8"))).toEqual(original);
});

test("a panel without a confirmed ramp never offers the control", () => {
  const outputs = outputsOf({ outputs: [panel, { name: "eDP-2", mode }, external] });
  expect(
    monitorsOf(outputs)
      .filter((item) => item.builtIn && item.gammaSupported)
      .map((item) => item.name),
  ).toEqual(["eDP-1"]);
});

test("a saved setting returns on reconnect, never dims another display and keeps global Night Shift independent", async () => {
  const events = listening();
  let supported = false;
  const writes: unknown[] = [];
  const host = fakeCompositor(async (method, params) => {
    if (method === "outputs") return { outputs: [external, { ...panel, gammaSupported: supported }] };
    writes.push(params);
    return {};
  }, events);
  const path = join(dir, "saved.json");
  writeFileSync(path, JSON.stringify({ displays: { "eDP-1": { softwareBrightness: 55 }, "DP-2": { softwareBrightness: 30 } } }));
  const settings = new SettingsStore(path);
  const stop = followSoftwareBrightness(host, () => settings.getSnapshot().data.displays, settings.subscribe);
  await idle();
  expect(writes).toEqual([]);
  supported = true;
  events.emit({ event: "outputs-changed" });
  await idle();
  expect(writes).toEqual([local(0.55)]);
  settings.patch("nightShift", { kelvin: 4300 });
  await idle();
  expect(writes).toHaveLength(1);
  settings.setSoftwareBrightness(panel.name, 100);
  await idle();
  expect(writes).toEqual([local(0.55), local(1)]);
  stop();
  settings.setSoftwareBrightness(panel.name, 40);
  events.emit({ event: "outputs-changed" });
  await idle();
  expect(writes).toHaveLength(2);
});

test("reset while the driver is writing a dimmer ramp always finishes at neutral", async () => {
  const entered = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const writes: unknown[] = [];
  const host = fakeCompositor(async (method, params) => {
    if (method === "outputs") return { outputs: [panel] };
    writes.push(params);
    entered.resolve();
    await release.promise;
    return {};
  }, listening());
  const settings = new SettingsStore(join(dir, "reset.json"));
  const stop = followSoftwareBrightness(host, () => settings.getSnapshot().data.displays, settings.subscribe);
  settings.setSoftwareBrightness(panel.name, 65);
  await entered.promise;
  settings.setSoftwareBrightness(panel.name, 50);
  settings.setSoftwareBrightness(panel.name, 100);
  release.resolve();
  await idle();
  expect(writes).toEqual([local(0.65), local(1)]);
  stop();
});
