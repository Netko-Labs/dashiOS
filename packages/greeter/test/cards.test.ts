/** The cards at rest (LK-13): the battery read from sysfs, and both in words. */

import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BatteryWatch, batteryOf } from "../src/battery.ts";
import { cardsOf } from "../src/cards.ts";
import { WEATHER_STALE_MS } from "../src/weather.ts";

const own = (status: string, capacity = "76") => ({ type: "Battery", scope: "System", present: "1", capacity, status });
const NOW = Date.UTC(2026, 11, 22, 12);
const WEATHER = { place: "Bogotá", temperature: 18, code: 3, high: 21, low: 12, at: NOW };

test("the computer's own battery: what it does, and two as one", () => {
  expect(["Charging", "Discharging", "Full", "Not charging", "Unknown"].map((status) => batteryOf([own(status)])?.state)).toEqual([
    "charging",
    "discharging",
    "full",
    "plugged",
    "discharging",
  ]);
  expect(batteryOf([own("Full", "100"), own("Charging", "51")])).toEqual({ percent: 76, state: "charging" });
});

test("no battery: a desktop, a mouse's, an empty bay, one that says no charge", () => {
  const none = [[], [{ type: "Mains" }], [{ ...own("Discharging"), scope: "Device" }], [{ ...own("Unknown"), present: "0" }], [own("Full", "")]];
  expect(none.map((supplies) => batteryOf(supplies))).toEqual(none.map(() => null));
});

test("read from its folder, and said only when it changes", async () => {
  const root = mkdtempSync(join(tmpdir(), "greeter-battery-"));
  try {
    const put = (files: Record<string, string>): void => {
      mkdirSync(join(root, "BAT0"), { recursive: true });
      for (const [file, text] of Object.entries(files)) writeFileSync(join(root, "BAT0", file), `${text}\n`);
    };
    put({ type: "Battery", capacity: "76", status: "Discharging" });
    const watch = new BatteryWatch(root);
    let heard = 0;
    watch.subscribe(() => heard++);
    await watch.refresh();
    await watch.refresh();
    expect([watch.get(), heard]).toEqual([{ percent: 76, state: "discharging" }, 1]);
    put({ status: "Charging" });
    await watch.refresh();
    expect([watch.get()?.state, heard]).toEqual(["charging", 2]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the cards say it in the mockup's words, and one with nothing to say is left out", () => {
  const cards = cardsOf(WEATHER, { percent: 76, state: "charging" }, NOW);
  expect(cards.map(({ key, label, figure, line }) => [key, label, figure, line])).toEqual([
    ["weather", "Bogotá", "18°", "Cloudy · H 21° L 12°"],
    ["battery", "Battery", "76%", "Charging"],
  ]);
  expect(cardsOf(null, null, NOW)).toEqual([]);
  expect(cardsOf(WEATHER, null, NOW + WEATHER_STALE_MS + 1)).toEqual([]);
});
