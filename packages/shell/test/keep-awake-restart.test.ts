/**
 * A shell that restarts (`dashi-session reload-shell`, a crash) while Keep
 * Awake is on: it comes back on, and idle acts on nothing before the holds are
 * wired, nor on idle time counted before the shell started (D1490, D1491).
 */

import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CompositorEvent } from "../src/compositor/events.ts";
import { IdlePolicy } from "../src/idle.ts";
import { keepHolds, keptHolds } from "../src/inhibit/index.ts";
import { InhibitFlag, InhibitStore } from "../src/inhibit/store.ts";
import { KeptStore, keptFile, parseKept, RESTORED_FALLBACK_MS, restoredUntil, startKeepAwake } from "../src/keepawake/index.ts";
import { SessionFile, sessionFile } from "../src/shared/session-state/index.ts";
import { fakeCompositor } from "./support/compositor.ts";
import { fakeClockEachTest } from "./support/time.ts";

const clock = fakeClockEachTest();
const HOUR = 3_600_000;
const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function sessionDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "dashi-keep-awake-"));
  dirs.push(dir);
  return dir;
}

/** One shell's Keep Awake, with nothing real behind it but the kept file. */
function shell(path: string, holds = new InhibitStore()) {
  const none = { get: () => undefined, subscribe: () => () => {} };
  const runtime = startKeepAwake({
    takeLock: null,
    holds,
    lid: null,
    outputs: null,
    battery: { get: () => null, subscribe: () => () => {} },
    settings: { ...none, saveLid: () => {} },
    lock: () => {},
    dark: () => {},
    sleep: () => {},
    say: () => {},
    runs: { runs: () => [], running: () => false, subscribe: () => () => {} },
    downloads: async () => null,
    heat: () => null,
    kept: new KeptStore(path),
  });
  return { runtime, holds };
}

function idleHost() {
  const listeners = new Set<(event: CompositorEvent) => void>();
  const host = fakeCompositor(async () => ({}), {
    on: (listener: (event: CompositorEvent) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  });
  const emit = (event: CompositorEvent): void => {
    for (const listener of listeners) listener(event);
  };
  return { host, emit };
}

test("Keep Awake until off survives a shell restart, and its hold is back before anything reads it", () => {
  const path = join(sessionDir(), "dashi-keep-awake-3.json");
  const first = shell(path);
  first.runtime.keepAwake.turnOn({ kind: "off" });
  // The old shell stops (a reload): its hold goes with it, the file stays.
  first.runtime.close();
  expect(parseKept(readFileSync(path, "utf8"))).toEqual({ until: { kind: "off" }, by: { kind: "person" } });
  const second = shell(path);
  expect(second.runtime.keepAwake.getSnapshot()).toMatchObject({ on: true, until: { kind: "off" }, by: { kind: "person" } });
  expect(second.holds.blocks(InhibitFlag.idle) && second.holds.blocks(InhibitFlag.suspend)).toBe(true);
  // Turned off, it is forgotten: the next shell starts with it off.
  second.runtime.keepAwake.turnOff();
  second.runtime.close();
  expect(shell(path).runtime.keepAwake.getSnapshot().on).toBe(false);
});

test("a time keeps its deadline across a restart, and one that passed meanwhile stays off", () => {
  const path = join(sessionDir(), "dashi-keep-awake.json");
  const first = shell(path);
  const at = clock.now() + HOUR;
  first.runtime.keepAwake.turnOn({ kind: "time", at, length: "hour" });
  first.runtime.close();
  expect(shell(path).runtime.keepAwake.getSnapshot().until).toEqual({ kind: "time", at, length: "hour" });
  writeFileSync(path, JSON.stringify({ version: 1, until: { kind: "time", at: clock.now() - 1, length: "hour" }, by: { kind: "person" } }));
  expect(shell(path).runtime.keepAwake.getSnapshot().on).toBe(false);
});

test("a run or a download it waited for comes back as an hour from the restart; a broken file is nothing", () => {
  const now = clock.now();
  const run = { kind: "runs", runs: [{ id: "agent:4", name: "Claude Code", where: "lisbon" }] } as const;
  expect(restoredUntil(run, now)).toEqual({ kind: "time", at: now + RESTORED_FALLBACK_MS, length: "hour" });
  expect(restoredUntil({ kind: "downloads", ids: ["7"] }, now)).toEqual({ kind: "time", at: now + RESTORED_FALLBACK_MS, length: "hour" });
  expect(parseKept("{")).toBeNull();
  expect(parseKept(JSON.stringify({ version: 1, until: { kind: "forever" }, by: { kind: "person" } }))).toBeNull();
  // The file lives in the session's runtime directory, named for the login session; none without one.
  expect(keptFile({ XDG_RUNTIME_DIR: "/run/user/1000", XDG_SESSION_ID: "3" })).toBe("/run/user/1000/dashi-keep-awake-3.json");
  expect(keptFile({ XDG_RUNTIME_DIR: "/run/user/1000", XDG_SESSION_ID: "../x" })).toBe("/run/user/1000/dashi-keep-awake.json");
  expect(keptFile({})).toBeNull();
});

test("an app's hold survives a shell restart with its id, so its UnInhibit still finds it; Keep Awake's is not kept", () => {
  const path = sessionFile({ XDG_RUNTIME_DIR: sessionDir(), XDG_SESSION_ID: "3" }, "dashi-holds") ?? "";
  const first = new InhibitStore();
  const stop = keepHolds(first, new SessionFile(path, "the apps' holds"));
  first.add({ owner: "dashi:keep-awake", appId: "keep-awake", reason: "Keep Awake", flags: InhibitFlag.idle | InhibitFlag.suspend, via: "dashi" });
  const cookie = first.add({ owner: ":1.40", appId: "helium", reason: "Playing video", flags: InhibitFlag.idle, via: "screensaver" });
  stop();
  const kept = keptHolds(new SessionFile(path, "the apps' holds"));
  expect(kept.map((hold) => [hold.id, hold.owner, hold.via])).toEqual([[cookie ?? 0, ":1.40", "screensaver"]]);
  // The next shell takes it back (for a caller still on the bus: portal-host/service.ts asks).
  const second = new InhibitStore();
  second.restore(kept);
  expect(second.blocks(InhibitFlag.idle)).toBe(true);
  // A new hold never takes a kept id; the app's own UnInhibit lets go.
  expect(second.add({ owner: ":1.41", appId: "mpv", reason: "", flags: InhibitFlag.idle, via: "portal" })).toBe((cookie ?? 0) + 1);
  expect(second.release(cookie ?? 0, ":1.40")).toBe(true);
});

test("idle: no threshold acts before the holds are wired; then Keep Awake's hold keeps the computer up", async () => {
  const fake = idleHost();
  const idle = new IdlePolicy(fake.host);
  let slept = 0;
  idle.onSleep = () => slept++;
  await idle.sleepAfter(0.04);
  await clock.advance(50);
  // The compositor's clock outlived the old shell: the threshold arrives before anyone said what holds.
  fake.emit({ event: "idle", seconds: 0.04 });
  expect(slept).toBe(0);
  const holds = new InhibitStore();
  holds.add({ owner: "dashi:keep-awake", appId: "keep-awake", reason: "Keep Awake", flags: InhibitFlag.idle | InhibitFlag.suspend, via: "dashi" });
  idle.holdWith({ screen: () => holds.blocks(InhibitFlag.idle), sleep: () => holds.blocks(InhibitFlag.suspend) });
  await clock.advance(200);
  expect(slept).toBe(0);
  idle.stop();
});

test("idle: a fresh shell counts a threshold the compositor reports at once from its own start, not from before", async () => {
  const fake = idleHost();
  const idle = new IdlePolicy(fake.host);
  let slept = 0;
  idle.onSleep = () => slept++;
  idle.holdWith({ screen: () => false, sleep: () => false });
  await idle.sleepAfter(0.04);
  // Away for an hour already: the compositor says so as soon as the thresholds arrive.
  fake.emit({ event: "idle", seconds: 0.04 });
  await clock.advance(30);
  expect(slept).toBe(0);
  await clock.advance(20);
  expect(slept).toBe(1);
  idle.stop();
});

test("idle: the person coming back cancels a threshold owed from before the shell started", async () => {
  const fake = idleHost();
  const idle = new IdlePolicy(fake.host);
  let slept = 0;
  idle.onSleep = () => slept++;
  idle.holdWith({ screen: () => false, sleep: () => false });
  await idle.sleepAfter(0.04);
  fake.emit({ event: "idle", seconds: 0.04 });
  fake.emit({ event: "active" });
  await clock.advance(100);
  expect(slept).toBe(0);
  idle.stop();
});
