/** The TV's Display, Network and Date & Time sections (docs/tv/design.md, "Settings"; decisions.md D1756). */

import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Monitor } from "../src/display-config/index.ts";
import { SettingsStore } from "../src/settings-app/index.ts";
import { FlagsStore } from "../src/shared/control-center/index.ts";
import { keepStep } from "../src/television/lib/keep.tsx";
import { DisplayPart, NIGHT_SCHEDULE, screenSizes } from "../src/television/lib/settings/display.ts";
import { NetworkPart, type TextAsk } from "../src/television/lib/settings/network.ts";
import { TimePart, zoneHint, zoneMatches } from "../src/television/lib/settings/time.ts";
import type { WifiNetwork } from "../src/wifi/index.ts";
import { settle } from "./support/time.ts";

const dir = mkdtempSync(join(tmpdir(), "tv-settings-system-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
let files = 0;
const still = { subscribe: () => () => {} };
const stores = () => ({ settings: new SettingsStore(join(dir, `${files++}.json`)), flags: new FlagsStore(null) });

const mode = (width: number, height: number, refreshMhz: number, current = false) => ({ width, height, refreshMhz, preferred: current, current });
const TV_SCREEN: Monitor = {
  name: "HDMI-A-1",
  make: "Samsung",
  model: "LS32AG32x",
  serial: "",
  builtIn: false,
  enabled: true,
  lit: true,
  primary: true,
  widthMm: 700,
  heightMm: 390,
  scale: 1.5,
  frame: { x: 0, y: 0, width: 1280, height: 720 },
  mode: { width: 1920, height: 1080, refreshMhz: 144000 },
  modes: [mode(1920, 1080, 144000, true), mode(1920, 1080, 60000), mode(1280, 720, 60000)],
  rotation: 0,
  flipped: false,
  vrr: { supported: false, active: false, mode: "off" },
};

test("a 1080p screen's sizes are its TV scale, one up, and one and two down", () => {
  expect(screenSizes(TV_SCREEN)).toEqual([
    { name: "Larger", scale: 1.75 },
    { name: "Default", scale: 1.5 },
    { name: "Smaller", scale: 1.25 },
    { name: "Smallest", scale: 1 },
  ]);
});

function display() {
  const asked: unknown[] = [];
  const done = { kept: true, reverted: false };
  const displays = {
    monitors: async () => [TV_SCREEN],
    setScale: async (name: string, scale: number) => {
      asked.push({ name, scale });
      return done;
    },
    setMode: async (name: string, to: unknown) => {
      asked.push({ name, to });
      return { kept: false, reverted: true };
    },
  };
  const own = stores();
  const part = new DisplayPart({ stores: own, displays, screen: { ...still, getSnapshot: () => ({ name: "HDMI-A-1" }) }, flags: own.flags });
  const words = (id: string) => part.lines().find((line) => line.id === id)?.words;
  return { part, asked, words, own };
}

test("Smaller lowers the scale, a refresh rate is tried and says when it went back", async () => {
  const { part, asked, words } = display();
  await part.refresh();
  expect([words("size"), words("resolution"), words("rate")]).toEqual(["Default", "1920 × 1080", "144 Hz"]);
  expect(part.lines()[0]?.note).toBe("LS32AG32x, 32 inches · 1280 × 720 points");
  part.step("size", 1);
  part.step("rate", 1);
  await settle();
  expect(asked).toEqual([
    { name: "HDMI-A-1", scale: 1.25 },
    { name: "HDMI-A-1", to: { width: 1920, height: 1080, refreshMhz: 60000 } },
  ]);
  expect(words("rate")).toBe("Went back");
});

test("Night Shift goes Off, On, then on a schedule, and back", () => {
  const { part, words, own } = display();
  expect(words("night")).toBe("Off");
  part.step("night", 1);
  expect([words("night"), own.flags.getSnapshot().night]).toEqual(["On", true]);
  part.step("night", 1);
  expect([words("night"), own.settings.getSnapshot().data.nightShift]).toEqual(["9 PM to 7 AM", expect.objectContaining(NIGHT_SCHEDULE)]);
  part.step("night", 1);
  expect([words("night"), own.flags.getSnapshot().night]).toEqual(["Off", false]);
});

const network = (over: Partial<WifiNetwork>): WifiNetwork => ({
  key: "6361",
  ssid: "Casa",
  signal: 80,
  bars: 3,
  security: "psk",
  secured: true,
  known: false,
  apId: "/ap/1",
  profile: null,
  ...over,
});

test("a secured network asks for its password with the TV's keys, and only NetworkManager gets it", async () => {
  const asks: TextAsk[] = [];
  const joined: unknown[] = [];
  const casa = network({});
  const part = new NetworkPart({
    wifi: {
      ...still,
      getSnapshot: () => ({ available: true, current: null, networks: [casa], saved: [], join: { phase: "idle" } }) as never,
      open: () => {},
      close: () => {},
      join: async (to, password) => {
        joined.push([to.ssid, password]);
        return { ok: false, reason: "wrong-password" };
      },
    },
    radio: { read: async () => true, set: async () => {} },
    netinfo: { ...still, getSnapshot: () => ({ ethernet: [] }) as never, refresh: async () => {} },
    askText: (ask) => asks.push(ask),
  });
  await part.refresh();
  expect(part.lines().map((line) => [line.id, line.words, line.mark])).toEqual([
    ["wifi", "On", undefined],
    ["network:6361", "Strong", "lock"],
  ]);
  part.step("network:6361");
  expect(asks[0]?.secure).toBe(true);
  expect(asks[0]?.answer("")).toBe("Type the password first");
  expect(asks[0]?.answer("hunter22")).toBeNull();
  await settle();
  expect(joined).toEqual([["Casa", "hunter22"]]);
  expect(part.lines()[1]?.words).not.toBe("Joining…");
  expect(JSON.stringify(part.lines())).not.toContain("hunter22");
});

const BOGOTA = { id: "America/Bogota", area: "America", city: "Bogotá", country: "Colombia", offset: -300 };
const ZONES = [BOGOTA, { id: "Asia/Jakarta", area: "Asia", city: "Bogor", country: "Indonesia", offset: 420 }];

test("a time zone is found by typing a city, and asks timedated", async () => {
  expect(zoneHint(ZONES, "")).toBe("Type a city, then OK");
  expect(zoneHint(ZONES, "zzz")).toBe("No city by that name");
  expect(zoneHint(ZONES, "Bog")).toBe("OK sets Bogor, Indonesia · Left chooses another");
  expect(zoneMatches(ZONES, "Bog", new Date("2026-12-19T15:00:00Z"))).toEqual([
    { title: "Bogor", detail: "Indonesia", trailing: "GMT+7 · 10:00 PM" },
    { title: "Bogotá", detail: "Colombia", trailing: "GMT−5 · 10:00 AM" },
  ]);
  const set: string[] = [];
  const asks: TextAsk[] = [];
  const part = new TimePart({
    stores: stores(),
    region: {
      ...still,
      getSnapshot: () => ({ available: true, timezone: "America/Bogota", ntp: true, canNtp: true, zones: ZONES, busy: false, error: null }) as never,
      setTimezone: async (id) => {
        set.push(id);
        return null;
      },
      setNtp: async () => "denied",
    },
    askText: (ask) => asks.push(ask),
    now: () => new Date("2026-12-19T15:00:00Z"),
  });
  const words = (id: string) => part.lines().find((line) => line.id === id)?.words;
  expect([words("ntp"), words("zone"), words("today")]).toEqual(["On", "Bogotá (GMT−5)", "Saturday, December 19"]);
  part.step("zone");
  expect(asks[0]?.answer("bogot")).toBeNull();
  // The second city the words name, chosen from the list.
  expect(asks[0]?.matches?.choose(1, "Bog")).toBeNull();
  part.step("ntp");
  expect(words("ntp")).toBe("Waiting for the password");
  await settle();
  expect(set).toEqual(["America/Bogota", "America/Bogota"]);
  expect(words("ntp")).toContain("Not changed");
});

test("the keep question: Left and Right choose, Center answers, Back goes back", () => {
  expect(keepStep(1, { kind: "choose", held: false })).toEqual({ at: 1, answer: true });
  expect(keepStep(1, { kind: "move", direction: "left" })).toEqual({ at: 0 });
  expect(keepStep(0, { kind: "choose", held: false })).toEqual({ at: 0, answer: false });
  expect(keepStep(1, { kind: "back", held: false })).toEqual({ at: 1, answer: false });
});
