/**
 * Keep Awake's pure parts: its words, the rows for how long, its settings,
 * the processor's heat read from sysfs, Helium's downloads, the monitor
 * check, the development lid and a lock logind refuses.
 */

import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { devLid } from "../src/display-config/lid.ts";
import { bytesLeft, lengthChoices } from "../src/keepawake/choices.ts";
import { DownloadWatch, downloadsGoing } from "../src/keepawake/lib/downloads.ts";
import { WantedLock } from "../src/keepawake/lib/locks.ts";
import { devPanels, hasMonitor } from "../src/keepawake/lib/monitors.ts";
import { DEFAULT_HOT_C, readHeat, type ThermalFiles } from "../src/keepawake/lib/thermal.ts";
import { KEEP_AWAKE_DEFAULTS, KEEP_AWAKE_FIELDS, keepAwakeSettings, lengthMs, limitMs, limitWords } from "../src/keepawake/settings.ts";
import type { KeepAwakeSnapshot } from "../src/keepawake/types.ts";
import { barLabel, barTime, batteryLine, guardLine, leftWords, lidLine, stateLine, tileLine } from "../src/keepawake/words.ts";
import { settle } from "./support/time.ts";

const NOW = Date.UTC(2026, 11, 1, 9, 41);
const MIN = 60_000;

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

test("the time left is the battery's words, by the minute, up to the next one", () => {
  expect(leftWords(84 * MIN)).toBe("1 h 24 min");
  expect(leftWords(83 * MIN + 1)).toBe("1 h 24 min");
  expect(leftWords(36 * MIN)).toBe("36 min");
  expect(leftWords(65 * MIN)).toBe("1 h 5 min");
  expect(leftWords(120 * MIN)).toBe("2 h");
  expect(leftWords(20_000)).toBe("1 min");
  expect(leftWords(-5)).toBe("1 min");
});

test("the menu's state line says what it does, and who turned it on", () => {
  const on = (until: KeepAwakeSnapshot["until"], by: KeepAwakeSnapshot["by"] = { kind: "person" }) => stateLine(snapshot({ on: true, until, by }), NOW, []);
  expect(stateLine(snapshot({}), NOW, [])).toBe("Off · it sleeps as you set");
  expect(stateLine(snapshot({}), NOW, ["Firefox"])).toBe("Off · Firefox keeps it awake");
  expect(stateLine(snapshot({}), NOW, ["Firefox", "Steam"])).toBe("Off · 2 apps keep it awake");
  expect(on({ kind: "off" })).toBe("On until you turn it off");
  expect(on({ kind: "time", at: NOW + 84 * MIN, length: "two-hours" })).toBe("On · 1 h 24 min left");
  expect(on({ kind: "runs", runs: [{ id: "agent:1", name: "Claude Code", where: "lisbon" }] })).toBe("On until Claude Code finishes");
  expect(
    on({
      kind: "runs",
      runs: [
        { id: "agent:1", name: "Claude Code", where: null },
        { id: "run:2", name: "Codex", where: null },
      ],
    }),
  ).toBe("On until the agents finish");
  expect(on({ kind: "downloads", ids: ["7"] })).toBe("On until the download finishes");
  expect(on({ kind: "time", at: NOW + 30 * MIN, length: "minutes" }, { kind: "agent", id: 3, name: "Claude Code" })).toBe("On for Claude Code · 30 min left");
});

test("the tile's line says On or Off first, never Awake while off (D1160); the bar's time and its spoken label", () => {
  const timed = snapshot({ on: true, until: { kind: "time", at: NOW + 84 * MIN, length: "two-hours" } });
  expect(tileLine(snapshot({}), NOW, [])).toBe("Off");
  expect(tileLine(snapshot({}), NOW, ["Firefox"])).toBe("Off · Firefox");
  expect(tileLine(snapshot({ on: true, until: { kind: "off" } }), NOW, [])).toBe("On");
  expect(tileLine(timed, NOW, [])).toBe("On · 1 h 24 min");
  expect(barTime(timed, NOW)).toBe("1 h 24 min");
  expect(barTime(snapshot({ on: true, until: { kind: "off" } }), NOW)).toBeNull();
  expect(barLabel(snapshot({}), NOW)).toBe("Keep Awake, off");
  expect(barLabel({ ...timed, settings: { ...KEEP_AWAKE_DEFAULTS, lid: true } }, NOW)).toBe("Keep Awake, on · 1 h 24 min left, with the lid closed too");
});

test("the lid's lines and each guard's one line", () => {
  expect(lidLine(true, false)).toBe("The screen locks; apps keep running");
  expect(lidLine(false, false)).toBe("Closing the lid puts it to sleep");
  expect(lidLine(true, true)).toBe("This computer doesn't allow it");
  expect(batteryLine("2h")).toBe("On battery it sleeps after 2 h shut, or at 10%");
  expect(batteryLine("none")).toBe("On battery it sleeps at 10%");
  expect(guardLine("battery", false, "2h")).toBe("Stopped at 10% battery.");
  expect(guardLine("battery", true, "2h")).toBe("Slept at 10% battery, with the lid closed.");
  expect(guardLine("heat", true, "2h")).toBe("Slept to cool down: it got hot with the lid closed.");
  expect(guardLine("limit", true, "2h")).toBe("Slept after 2 hours shut, on battery.");
  expect(guardLine("limit", true, "1h")).toBe("Slept after 1 hour shut, on battery.");
});

test("for how long: the three always, a run's and a download's only while one runs; the one it waits for ticked", () => {
  const timeOf = () => "11:05 AM";
  const off = lengthChoices(snapshot({}), timeOf);
  expect(off.map((choice) => [choice.label, choice.checked])).toEqual([
    ["For 1 hour", false],
    ["For 2 hours", false],
    ["Until I turn it off", false],
  ]);
  const busy = snapshot({
    on: true,
    until: { kind: "time", at: NOW + 84 * MIN, length: "two-hours" },
    runs: [{ id: "agent:1", name: "Claude Code", where: "lisbon" }],
    downloads: [{ id: "7", left: 2_100_000_000 }],
  });
  const rows = lengthChoices(busy, timeOf);
  expect(rows.map((choice) => [choice.label, choice.detail, choice.checked])).toEqual([
    ["For 1 hour", null, false],
    ["For 2 hours", "until 11:05 AM", true],
    ["Until I turn it off", null, false],
    ["Until Claude Code finishes", "lisbon", false],
    ["Until the download finishes", "2.1 GB left", false],
  ]);
  expect(rows[0]?.until(NOW)).toEqual({ kind: "time", at: NOW + 60 * MIN, length: "hour" });
  expect(rows[3]?.until(NOW)).toEqual({ kind: "runs", runs: [{ id: "agent:1", name: "Claude Code", where: "lisbon" }] });
  expect(rows[4]?.until(NOW)).toEqual({ kind: "downloads", ids: ["7"] });
  expect([bytesLeft(640_000_000), bytesLeft(5_000), bytesLeft(null)]).toEqual(["640 MB left", "5 KB left", null]);
});

test("settings: the design's defaults, each length and limit in time and words, and what settings.json may hold", () => {
  expect(keepAwakeSettings(undefined)).toEqual({ length: "until-off", lid: false, limit: "2h", bar: "always" });
  expect(keepAwakeSettings({ lid: true, limit: "4h" })).toEqual({ length: "until-off", lid: true, limit: "4h", bar: "always" });
  expect([lengthMs("hour"), lengthMs("two-hours"), lengthMs("until-off")]).toEqual([3_600_000, 7_200_000, null]);
  expect([limitMs("1h"), limitMs("4h"), limitMs("none")]).toEqual([3_600_000, 14_400_000, null]);
  expect([limitWords("1h"), limitWords("2h")]).toEqual(["1 hour", "2 hours"]);
  expect(KEEP_AWAKE_FIELDS.limit.parse("3h").ok).toBe(false);
  expect(KEEP_AWAKE_FIELDS.bar.parse("while-on").ok).toBe(true);
});

/** A sysfs of paths to words. */
const sysfs = (files: Record<string, string>): ThermalFiles => ({
  list: (dir) => [
    ...new Set(
      Object.keys(files)
        .filter((path) => path.startsWith(`${dir}/`))
        .map((path) => path.slice(dir.length + 1).split("/")[0] ?? ""),
    ),
  ],
  read: (path) => files[path] ?? null,
});

test("heat: the hottest processor sensor, against the lowest passive or hot trip point, else a critical mark less 5, else 95 °C", () => {
  const k10 = {
    "/c/hwmon/hwmon8/name": "k10temp",
    "/c/hwmon/hwmon8/temp1_input": "88250",
    "/c/hwmon/hwmon4/name": "nvme",
    "/c/hwmon/hwmon4/temp1_input": "99000",
  };
  expect(readHeat("/c", sysfs(k10))).toEqual({ temp: 88.25, hot: DEFAULT_HOT_C });
  const zone = {
    ...k10,
    "/c/thermal/thermal_zone0/type": "acpitz",
    "/c/thermal/thermal_zone0/temp": "91000",
    "/c/thermal/thermal_zone0/trip_point_0_type": "critical",
    "/c/thermal/thermal_zone0/trip_point_0_temp": "105000",
    "/c/thermal/thermal_zone0/trip_point_1_type": "passive",
    "/c/thermal/thermal_zone0/trip_point_1_temp": "90000",
    "/c/thermal/thermal_zone0/trip_point_2_type": "hot",
    "/c/thermal/thermal_zone0/trip_point_2_temp": "45000",
    "/c/thermal/thermal_zone1/type": "iwlwifi_1",
    "/c/thermal/thermal_zone1/temp": "120000",
  };
  expect(readHeat("/c", sysfs(zone))).toEqual({ temp: 91, hot: 90 });
  const intel = { "/c/hwmon/hwmon3/name": "coretemp", "/c/hwmon/hwmon3/temp1_input": "70000", "/c/hwmon/hwmon3/temp1_crit": "100000" };
  expect(readHeat("/c", sysfs(intel))).toEqual({ temp: 70, hot: 95 });
  expect(readHeat("/c", sysfs({ "/c/hwmon/hwmon0/name": "ACAD" }))).toBeNull();
});

test("downloads: only those in progress, with what is left; the watch tells when the list changes", async () => {
  const records = [
    { id: 7, state: "in_progress", bytes: 100, total: 1100 },
    { id: 8, state: "complete", bytes: 10, total: 10 },
    { id: 9, state: "in_progress", bytes: 5 },
    { nonsense: true },
  ];
  expect(downloadsGoing(records)).toEqual([
    { id: "7", left: 1000 },
    { id: "9", left: null },
  ]);
  expect(downloadsGoing("nope")).toEqual([]);
  let changes = 0;
  let answer: unknown = records;
  const watch = new DownloadWatch(
    async () => answer,
    () => changes++,
  );
  await watch.refresh();
  await watch.refresh();
  answer = null;
  await watch.refresh();
  expect([changes, watch.now]).toEqual([2, []]);
});

test("a monitor is a screen other than the laptop's own that is on; DASHI_LID_PANEL names stand-ins", () => {
  expect(hasMonitor([{ name: "eDP-1", enabled: true }])).toBe(false);
  expect(
    hasMonitor([
      { name: "eDP-1", enabled: true },
      { name: "HDMI-A-1", enabled: true },
    ]),
  ).toBe(true);
  expect(
    hasMonitor([
      { name: "eDP-1", enabled: false },
      { name: "HDMI-A-1", enabled: false },
    ]),
  ).toBe(false);
  const panels = devPanels(" Virtual-1 , Virtual-2,");
  expect([...panels]).toEqual(["Virtual-1", "Virtual-2"]);
  expect(hasMonitor([{ name: "Virtual-1", enabled: true }], new Set(["Virtual-1"]))).toBe(false);
  expect(
    hasMonitor(
      [
        { name: "Virtual-1", enabled: true },
        { name: "Virtual-2", enabled: true },
      ],
      new Set(["Virtual-1"]),
    ),
  ).toBe(true);
});

test("DASHI_LID: a word, or a file of one", () => {
  expect(devLid(undefined)).toBeNull();
  expect(devLid("closed")?.closed).toBe(true);
  expect(devLid("open")?.closed).toBe(false);
  const dir = mkdtempSync(join(tmpdir(), "dashi-lid-"));
  try {
    const path = join(dir, "lid");
    writeFileSync(path, "closed\n");
    const lid = devLid(path);
    expect(lid?.closed).toBe(true);
    lid?.close();
    expect(devLid(join(dir, "missing"), () => null)?.closed).toBe(false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a lock logind refuses is not asked for again until it was let go of; one back after it stopped being wanted is let go", async () => {
  let asked = 0;
  let refuse = true;
  const released: string[] = [];
  const lock = new WantedLock(
    { what: "handle-lid-switch", who: "Dashi", why: "test", mode: "block" },
    async () => {
      asked++;
      if (refuse) throw new Error("no");
      return { release: () => void released.push("released") };
    },
    () => {},
  );
  lock.want(true);
  await settle();
  lock.want(true);
  await settle();
  expect([asked, lock.refused]).toEqual([1, true]);
  lock.want(false);
  refuse = false;
  lock.want(true);
  lock.want(false);
  await settle();
  expect([asked, lock.holding, released]).toEqual([2, false, ["released"]]);
});
