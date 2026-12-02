/**
 * Keep Awake's controller (keepawake/controller.ts): its hold and logind
 * locks, its timers on the wall clock, the lid paths with ManualLid, the
 * three guards, and who may turn it off. logind is faked (support/keepawake.ts).
 */

import { expect, setSystemTime, test } from "bun:test";
import { InhibitFlag } from "../src/inhibit/store.ts";
import { HOT_FOR_MS } from "../src/keepawake/lib/guards.ts";
import { GUARD_TICK_MS, SLEEP_AFTER_RELEASE_MS } from "../src/keepawake/lib/timers.ts";
import { rig } from "./support/keepawake.ts";
import { fakeClockEachTest, settle } from "./support/time.ts";

const clock = fakeClockEachTest();
const HOUR = 3_600_000;

test("on: a hold idle reads and logind's idle:sleep block named Keep Awake; off lets both go, saying nothing", async () => {
  const { keepAwake, held, asked, holds, events } = rig();
  keepAwake.turnOn();
  await settle();
  expect([...held]).toEqual(["idle:sleep"]);
  expect(asked[0]).toEqual({ what: "idle:sleep", who: "Dashi", why: "Keep Awake", mode: "block" });
  expect(holds.blocks(InhibitFlag.idle) && holds.blocks(InhibitFlag.suspend)).toBe(true);
  // Never one of the apps keeping it awake.
  expect(holds.awake()).toEqual([]);
  expect(keepAwake.getSnapshot()).toMatchObject({ on: true, until: { kind: "off" }, by: { kind: "person" } });
  keepAwake.turnOff();
  await settle();
  expect([...held]).toEqual([]);
  expect(holds.blocks(InhibitFlag.idle)).toBe(false);
  expect(events).toEqual([]);
});

test("for an hour: it ends by itself at the time, quietly; another choice while on replaces the time", async () => {
  const { keepAwake, held, events } = rig({ settings: { length: "hour" } });
  keepAwake.turnOn();
  expect(keepAwake.getSnapshot().until).toEqual({ kind: "time", at: clock.now() + HOUR, length: "hour" });
  await clock.advance(HOUR - 60_000, 60_000);
  expect(keepAwake.getSnapshot().on).toBe(true);
  keepAwake.turnOn({ kind: "time", at: clock.now() + 2 * HOUR, length: "two-hours" });
  await clock.advance(HOUR, 60_000);
  expect(keepAwake.getSnapshot().on).toBe(true);
  await clock.advance(HOUR, 60_000);
  expect(keepAwake.getSnapshot()).toMatchObject({ on: false, until: null });
  expect([...held]).toEqual([]);
  expect(events).toEqual([]);
});

test("the time is the wall clock's: one that passed while the computer slept ends it at the next look", async () => {
  const { keepAwake } = rig({ settings: { length: "two-hours" } });
  keepAwake.turnOn();
  await clock.advance(30_000);
  // Asleep for three hours: the timers didn't run, the wall clock did.
  setSystemTime(clock.now() + 3 * HOUR);
  await clock.advance(60_000);
  expect(keepAwake.getSnapshot().on).toBe(false);
});

test("the lid option holds handle-lid-switch only while on; shut alone it locks and darkens, opened it lights", async () => {
  const { keepAwake, held, lid, events } = rig({ lid: false, settings: { lid: true } });
  await settle();
  expect([...held]).toEqual([]);
  keepAwake.turnOn();
  await settle();
  expect([...held].sort()).toEqual(["handle-lid-switch", "idle:sleep"]);
  expect(keepAwake.getSnapshot().lid).toMatchObject({ present: true, held: true, dark: false });
  lid?.set(true);
  expect(events).toEqual(["lock", "dark"]);
  expect(keepAwake.getSnapshot().lid).toMatchObject({ closed: true, dark: true });
  lid?.set(false);
  expect(events).toEqual(["lock", "dark", "light"]);
  // Still on, still holding.
  expect(keepAwake.getSnapshot().on).toBe(true);
  expect([...held].sort()).toEqual(["handle-lid-switch", "idle:sleep"]);
});

test("shut with a monitor: today's docked behaviour, nothing locks or darkens; the monitor unplugged, it does", async () => {
  const { keepAwake, lid, state, events } = rig({ lid: false, settings: { lid: true } });
  state.monitor = true;
  keepAwake.turnOn();
  await settle();
  lid?.set(true);
  expect(events).toEqual([]);
  state.monitor = false;
  keepAwake.changed();
  expect(events).toEqual(["lock", "dark"]);
});

test("ending shut with nobody to see: it lets go of everything, then asks to sleep once logind has seen them go", async () => {
  const { keepAwake, held, lid, events } = rig({ lid: false, settings: { lid: true } });
  keepAwake.turnOn();
  await settle();
  lid?.set(true);
  keepAwake.turnOff();
  expect(events).toEqual(["lock", "dark", "light"]);
  await clock.advance(SLEEP_AFTER_RELEASE_MS);
  expect(events).toEqual(["lock", "dark", "light", "sleep"]);
  expect([...held]).toEqual([]);
});

test("opened before the sleep is asked for: no sleep", async () => {
  const { keepAwake, lid, events } = rig({ lid: false, settings: { lid: true } });
  keepAwake.turnOn();
  await settle();
  lid?.set(true);
  keepAwake.turnOff();
  lid?.set(false);
  await clock.advance(SLEEP_AFTER_RELEASE_MS * 2);
  expect(events).not.toContain("sleep");
});

test("the lid option turned off while shut alone, here or in Settings: as if the lid had just closed without it", async () => {
  const { keepAwake, lid, state, events } = rig({ lid: false, settings: { lid: true } });
  keepAwake.turnOn();
  await settle();
  lid?.set(true);
  // Settings' switch writes settings.json; the controller hears it.
  state.settings = { ...state.settings, lid: false };
  keepAwake.changed();
  await clock.advance(SLEEP_AFTER_RELEASE_MS);
  expect(keepAwake.getSnapshot().on).toBe(false);
  expect(events).toEqual(["lock", "dark", "light", "sleep"]);
});

test("logind refuses the lid: the row says so, nothing darkens, Keep Awake still holds sleep off", async () => {
  const { keepAwake, refuse, held, lid, events } = rig({ lid: false, settings: { lid: true } });
  refuse.add("handle-lid-switch");
  keepAwake.turnOn();
  await settle();
  expect(keepAwake.getSnapshot().lid).toMatchObject({ held: false, refused: true });
  expect([...held]).toEqual(["idle:sleep"]);
  lid?.set(true);
  expect(events).toEqual([]);
});

test("low battery, the lid open: Keep Awake stops at 10 % and says so once; no sleep is asked for", async () => {
  const { keepAwake, state, events } = rig();
  state.battery = { percent: 11, discharging: true };
  keepAwake.turnOn();
  state.battery = { percent: 10, discharging: true };
  keepAwake.changed();
  await clock.advance(SLEEP_AFTER_RELEASE_MS);
  expect(keepAwake.getSnapshot().on).toBe(false);
  expect(events).toEqual(["say: Stopped at 10 % battery."]);
  // On a charger the charge doesn't matter.
  state.battery = { percent: 5, discharging: false };
  keepAwake.turnOn();
  expect(keepAwake.getSnapshot().on).toBe(true);
});

test("low battery, shut alone: it sleeps, and says it slept with the lid closed", async () => {
  const { keepAwake, lid, state, events } = rig({ lid: false, settings: { lid: true } });
  state.battery = { percent: 40, discharging: true };
  keepAwake.turnOn();
  await settle();
  lid?.set(true);
  state.battery = { percent: 9, discharging: true };
  keepAwake.changed();
  await clock.advance(SLEEP_AFTER_RELEASE_MS);
  expect(events).toEqual(["lock", "dark", "light", "say: Slept at 10 % battery, with the lid closed.", "sleep"]);
});

test("heat, shut alone: past the hot mark for two minutes it sleeps to cool down; a cool look starts the count again", async () => {
  const { keepAwake, lid, state, events } = rig({ lid: false, settings: { lid: true } });
  keepAwake.turnOn();
  await settle();
  lid?.set(true);
  state.heat = { temp: 97, hot: 95 };
  await clock.advance(HOT_FOR_MS - GUARD_TICK_MS, GUARD_TICK_MS);
  state.heat = { temp: 80, hot: 95 };
  await clock.advance(GUARD_TICK_MS);
  state.heat = { temp: 97, hot: 95 };
  await clock.advance(HOT_FOR_MS - GUARD_TICK_MS, GUARD_TICK_MS);
  expect(keepAwake.getSnapshot().on).toBe(true);
  await clock.advance(GUARD_TICK_MS * 2, GUARD_TICK_MS);
  expect(keepAwake.getSnapshot().on).toBe(false);
  await clock.advance(SLEEP_AFTER_RELEASE_MS);
  expect(events).toEqual(["lock", "dark", "light", "say: Slept to cool down: it got hot with the lid closed.", "sleep"]);
});

test("heat with the lid open, or a monitor attached, is the fans' business: no guard", async () => {
  const { keepAwake, state } = rig({ lid: false, settings: { lid: true } });
  state.heat = { temp: 105, hot: 95 };
  keepAwake.turnOn();
  await clock.advance(HOT_FOR_MS * 2, GUARD_TICK_MS);
  expect(keepAwake.getSnapshot().on).toBe(true);
});

test("shut alone on battery for the limit, it sleeps; plugged in, the count starts again when it is unplugged", async () => {
  const { keepAwake, lid, state, events } = rig({ lid: false, settings: { lid: true, limit: "2h", length: "until-off" } });
  state.battery = { percent: 90, discharging: true };
  keepAwake.turnOn();
  await settle();
  lid?.set(true);
  await clock.advance(HOUR, 60_000);
  state.battery = { percent: 80, discharging: false };
  keepAwake.changed();
  await clock.advance(3 * HOUR, 60_000);
  expect(keepAwake.getSnapshot().on).toBe(true);
  state.battery = { percent: 80, discharging: true };
  keepAwake.changed();
  await clock.advance(2 * HOUR - 60_000, 60_000);
  expect(keepAwake.getSnapshot().on).toBe(true);
  // The guards look every 15 s while it is shut: it fires within one look of two hours.
  await clock.advance(60_000 + GUARD_TICK_MS, GUARD_TICK_MS);
  expect(keepAwake.getSnapshot().on).toBe(false);
  await clock.advance(SLEEP_AFTER_RELEASE_MS);
  expect(events.slice(-2)).toEqual(["say: Slept after 2 hours shut, on battery.", "sleep"]);
});

test("until the agents' runs finish: it ends quietly when the last one is gone", async () => {
  const { keepAwake, state, events } = rig();
  const runs = [
    { id: "agent:4", name: "Claude Code", where: "lisbon" },
    { id: "run:a1", name: "Codex", where: null },
  ];
  state.running = new Set(["agent:4", "run:a1"]);
  keepAwake.turnOn({ kind: "runs", runs });
  state.running.delete("agent:4");
  keepAwake.changed();
  expect(keepAwake.getSnapshot().on).toBe(true);
  state.running.delete("run:a1");
  keepAwake.changed();
  expect(keepAwake.getSnapshot().on).toBe(false);
  expect(events).toEqual([]);
});

test("until the download finishes: it ends when Helium no longer has it going", () => {
  const { keepAwake, state } = rig();
  state.downloads = [{ id: "7", left: 2_100_000_000 }];
  keepAwake.turnOn({ kind: "downloads", ids: ["7"] });
  expect(keepAwake.getSnapshot().on).toBe(true);
  state.downloads = [];
  keepAwake.changed();
  expect(keepAwake.getSnapshot().on).toBe(false);
});

test("agents: one turns it on for its own run; the person's or another's is left as it is; off is only its own", async () => {
  const { keepAwake, state } = rig();
  state.running = new Set(["agent:3"]);
  expect(keepAwake.forAgent({ id: 3, name: "Claude Code" }, null)).toBe("on");
  expect(keepAwake.getSnapshot()).toMatchObject({ until: { kind: "runs", runs: [{ id: "agent:3" }] }, by: { kind: "agent", id: 3 } });
  expect(keepAwake.forAgent({ id: 5, name: "Codex" }, 30)).toBe("already-on");
  expect(keepAwake.agentOff(5)).toBe("not-theirs");
  expect(keepAwake.forAgent({ id: 3, name: "Claude Code" }, 30)).toBe("on");
  expect(keepAwake.getSnapshot().until).toEqual({ kind: "time", at: clock.now() + 30 * 60_000, length: "minutes" });
  expect(keepAwake.agentOff(3)).toBe("off");
  expect(keepAwake.agentOff(3)).toBe("was-off");
  keepAwake.turnOn();
  expect(keepAwake.forAgent({ id: 3, name: "Claude Code" }, null)).toBe("already-on");
  expect(keepAwake.agentOff(3)).toBe("not-theirs");
  // Its connection gone: its own Keep Awake ends.
  keepAwake.turnOff();
  keepAwake.forAgent({ id: 3, name: "Claude Code" }, null);
  state.running.delete("agent:3");
  keepAwake.changed();
  expect(keepAwake.getSnapshot().on).toBe(false);
});

test("Allow Sleep: Keep Awake off, and the apps' holds there are now stop counting", () => {
  const { keepAwake, holds } = rig();
  holds.add({ owner: ":1.5", appId: "firefox", reason: "Playing video", flags: InhibitFlag.idle, via: "screensaver" });
  keepAwake.turnOn();
  keepAwake.allowSleep();
  expect(keepAwake.getSnapshot().on).toBe(false);
  expect(holds.blocks(InhibitFlag.idle)).toBe(false);
});

test("without a lid, the lid option holds nothing and the snapshot says there is none", async () => {
  const { keepAwake, held } = rig({ lid: null, settings: { lid: true } });
  keepAwake.turnOn();
  await settle();
  expect([...held]).toEqual(["idle:sleep"]);
  expect(keepAwake.getSnapshot().lid.present).toBe(false);
});
