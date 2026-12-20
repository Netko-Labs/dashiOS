/** The TV's settings (docs/tv/design.md, "Settings"): sections of lines, each changed in place, in the same file as a desktop's. */

import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SettingsStore } from "../src/settings-app/index.ts";
import type { ChangeResult, SignInState } from "../src/shared/accounts/index.ts";
import { FlagsStore } from "../src/shared/control-center/index.ts";
import { TvSettings, type TvSettingsNeeds } from "../src/television/lib/settings/model.ts";
import { SpeechSlot } from "../src/television/lib/settings/sound.ts";
import { settle } from "./support/time.ts";

const dir = mkdtempSync(join(tmpdir(), "tv-settings-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
let files = 0;

function tv(options: { signIn?: SignInState | null; answer?: ChangeResult } = {}) {
  const settings = new SettingsStore(join(dir, `${files++}.json`));
  const asked: unknown[] = [];
  const outputs = [
    { id: "hdmi", label: "The TV", current: true },
    { id: "jack", label: "Headphones", current: false },
  ];
  const answer = async (what: unknown): Promise<ChangeResult> => {
    asked.push(what);
    return options.answer ?? { ok: true };
  };
  const still = { subscribe: () => () => {} };
  const tvSettings = new TvSettings({
    stores: { settings, flags: new FlagsStore(null) },
    sound: {
      outputs: { ...still, getSnapshot: () => ({ outputs }), choose: async (id: string) => void asked.push(id) },
      levels: { ...still, getSnapshot: () => ({ output: null, input: null }), setLevel: async () => {} },
      speech: new SpeechSlot(),
    },
    bluetooth: {
      bluetooth: {
        ...still,
        getSnapshot: () => ({ available: false, powered: false, mine: [], nearby: [], busy: {}, failure: null, prompt: null }),
        refresh: async () => {},
      },
      power: async () => {},
    },
    updates: { check: { last: { checkedAt: null, apps: 0, system: 0 }, recount: async () => {} } },
    home: {
      tool: { status: async () => null, set: async () => ({ ok: true }), entities: async () => [] },
      home: { ...still, get: () => ({ online: false, tiles: [] }) },
    },
    displays: null,
    screen: { ...still, getSnapshot: () => null },
    flags: new FlagsStore(null),
    region: { ...still, getSnapshot: () => ({ available: false, timezone: "UTC", ntp: true, canNtp: false, zones: [] }) },
    wifi: { ...still, getSnapshot: () => ({ available: false, current: null, networks: [] }), open: () => {}, close: () => {} },
    radio: { read: async () => null, set: async () => {} },
    netinfo: { ...still, getSnapshot: () => ({ ethernet: [{ name: "end0", connected: true, address: "192.168.1.20" }] }), refresh: async () => {} },
    askText: () => {},
    signIn: {
      read: async () => (options.signIn === undefined ? { pin: "none", automatic: null } : options.signIn),
      setPin: (pin: string | null) => answer({ pin }),
      setAutomatic: (on: boolean) => answer({ automatic: on }),
    },
    choosePin: (chosen: (pin: string) => void) => chosen("4821"),
    user: "alexk",
    about: {
      about: () => ({ version: "0.10.0", os: null, hostname: "living-room", memory: 16 * 2 ** 30, disk: { total: 512e9, free: 301e9 } }),
      model: () => "Apple Mac mini (M2, 2023)",
      restart: () => void asked.push("restart"),
    },
    claude: async () => "signed-in",
    fireworks: async () => "missing",
    forget: async () => {},
    account: "dashi@tv",
  } as unknown as TvSettingsNeeds);
  const lines = () => tvSettings.getSnapshot().flatMap((section) => section.lines);
  const words = (id: string) => lines().find((line) => line.id === id)?.words;
  const section = (id: string) => tvSettings.getSnapshot().find((each) => each.id === id);
  return { tvSettings, settings, asked, words, section };
}

test("every section is listed, in the mockup's order, and those still to come say so", () => {
  const { tvSettings, section } = tv();
  expect(tvSettings.getSnapshot().map((each) => each.id)).toEqual([
    "display",
    "sound",
    "network",
    "bluetooth",
    "time",
    "voice",
    "home",
    "look",
    "signin",
    "updates",
    "about",
  ]);
  expect(section("look")?.lines.map((line) => line.id)).toContain("wallpaper");
  expect(section("display")?.lines.map((line) => line.id)).toEqual(["night", "accessibility/text-size", "battery/turn-display-off"]);
});

test("a switch turns over and a choice goes round, both ways, in settings.json", () => {
  const { tvSettings, settings, words } = tv();
  expect(words("accessibility/increase-contrast")).toBe("Off");
  tvSettings.step("accessibility/increase-contrast", 1);
  expect(words("accessibility/increase-contrast")).toBe("On");
  const first = words("accessibility/text-size");
  tvSettings.step("accessibility/text-size", -1);
  expect(words("accessibility/text-size")).not.toBe(first);
  tvSettings.step("accessibility/text-size", 1);
  expect(words("accessibility/text-size")).toBe(first);
  const before = words("clock");
  tvSettings.step("clock", 1);
  expect(words("clock")).not.toBe(before);
  expect(new SettingsStore(settings.path).getSnapshot().data).toEqual(settings.getSnapshot().data);
});

test("the wallpaper and where sound plays step through what there is", () => {
  const { tvSettings, asked, words } = tv();
  const wallpaper = words("wallpaper");
  tvSettings.step("wallpaper", 1);
  expect(words("wallpaper")).not.toBe(wallpaper);
  tvSettings.step("sound", 1);
  expect([words("sound"), asked]).toEqual(["The TV", ["jack"]]);
});

test("a TV's prints move until the person says otherwise, and the choice is written either way", () => {
  const { tvSettings, settings, words } = tv();
  expect([words("style"), settings.getSnapshot().data.wallpaper.style]).toEqual(["Live", undefined]);
  tvSettings.step("style", 1);
  expect([words("style"), settings.getSnapshot().data.wallpaper.style]).toEqual(["Static", "static"]);
  tvSettings.step("style", -1);
  expect([words("style"), settings.getSnapshot().data.wallpaper.style]).toEqual(["Live", "live"]);
});

test("the PIN and automatic sign-in are asked of dashi-signin, and say why when they stay as they were", async () => {
  const { tvSettings, asked, words } = tv({ signIn: { pin: "set", automatic: null }, answer: { ok: false, message: "Not changed." } });
  await tvSettings.refresh();
  expect([words("pin"), words("automatic")]).toEqual(["Set", "Off"]);
  tvSettings.step("automatic", 1);
  expect(words("automatic")).toBe("Waiting for the password");
  await settle();
  expect(words("automatic")).toBe("Not changed.");
  tvSettings.step("pin", 1);
  tvSettings.step("pin-remove", 1);
  await settle();
  expect(asked).toEqual([{ automatic: true }, { pin: "4821" }, { pin: null }]);
  // Looked at again, the lines are the values.
  await tvSettings.refresh();
  expect(words("automatic")).toBe("Off");
});

test("without dashi-signin those lines aren't there but Lock after is, and the cable says it is connected", async () => {
  const { tvSettings, words, section } = tv({ signIn: null });
  await tvSettings.refresh();
  expect([words("pin"), words("automatic"), words("version"), words("wired:end0")]).toEqual([undefined, undefined, "0.10.0", "Connected"]);
  expect(section("network")?.lines[0]?.note).toBe("192.168.1.20");
  expect(section("signin")?.lines.map((line) => line.id)).toEqual(["lock-after"]);
});

test("About: the name, Dashi, the computer, memory and storage; Restart only on a second Center", async () => {
  const { tvSettings, words, asked, section } = tv();
  await tvSettings.refresh();
  expect(section("about")?.lines.map((line) => `${line.name}: ${line.words}`)).toEqual([
    "Name: living-room",
    "Dashi: 0.10.0",
    "Computer: Apple Mac mini (M2, 2023)",
    "Memory: 16 GB",
    "Storage: 301 GB free of 512 GB",
    "Restart: ",
  ]);
  tvSettings.step("restart", 1);
  expect([words("restart"), asked]).toEqual(["Center again restarts it", []]);
  tvSettings.step("restart", 1);
  expect(asked).toEqual(["restart"]);
});

test("Lock after steps Never, when the screen turns off, 15 minutes, an hour, into idle.lockAfterSeconds", () => {
  const { tvSettings, settings, words } = tv();
  expect(words("lock-after")).toBe("Never");
  tvSettings.step("lock-after", 1);
  expect([words("lock-after"), settings.getSnapshot().data.idle.lockAfterSeconds]).toEqual(["When the screen turns off", 0]);
  tvSettings.step("lock-after", 1);
  tvSettings.step("lock-after", 1);
  tvSettings.step("lock-after", 1);
  expect([words("lock-after"), settings.getSnapshot().data.idle.lockAfterSeconds]).toEqual(["1 hour later", 3600]);
  tvSettings.step("lock-after", -1);
  tvSettings.step("lock-after", -1);
  tvSettings.step("lock-after", -1);
  expect([words("lock-after"), settings.getSnapshot().data.idle.lockAfterSeconds]).toEqual(["Never", undefined]);
});
