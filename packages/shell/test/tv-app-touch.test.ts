/**
 * An app's say in what the remote's touch is for (television/lib/app-touch.ts, D1724): a line on the TV shell's socket,
 * held while the connection lasts, heard only from the process that has the window it speaks for.
 */

import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { APP_TOUCH_SOCKET, AppTouch, MAX_LINE, MAX_RATE, MAX_SPEAKERS, parseWord, startedBy } from "../src/television/lib/app-touch.ts";
import { closeTelevision, television } from "./support/television.ts";
import { until } from "./support/time.ts";

afterEach(closeTelevision);

const TOASTI = "dev.netko.toasti";
const line = (app: string, touch: string): Uint8Array => new TextEncoder().encode(`${JSON.stringify({ app, touch })}\n`);
/** Processes and their parents: Toasti (100) started its Metal host (101), which has its window; 200 is another app. */
const PARENTS: Record<number, number> = { 101: 100, 100: 50, 50: 1, 200: 50 };
const parent = (pid: number): number | null => PARENTS[pid] ?? null;
const HOST_WINDOW = { appId: TOASTI, pid: 101 };

function touch(windows: { appId: string; pid: number | null }[] = [HOST_WINDOW], now = (): number => 0) {
  const heard: string[] = [];
  const live = { windows };
  const apps = new AppTouch({ path: null, windows: () => live.windows, parent, now });
  apps.subscribe(() => void heard.push(apps.wordOf(TOASTI) ?? "nothing"));
  return { apps, heard, live };
}

test("a word is one line of JSON: the app and what touch is for, and nothing else", () => {
  expect(parseWord('{"app":"dev.netko.toasti","touch":"pointer"}')).toEqual({ app: TOASTI, touch: "pointer" });
  expect(parseWord('{"app":"dev.netko.toasti","touch":"steps"}')?.touch).toBe("steps");
  for (const bad of [
    "",
    "pointer",
    '{"app":"a"}',
    '{"app":"","touch":"steps"}',
    '{"app":"a","touch":"mouse"}',
    '{"app":"a","touch":"steps","cursor":true}',
    '{"app":7,"touch":"steps"}',
    "[]",
  ]) {
    expect(parseWord(bad)).toBeNull();
  }
});

test("a process speaks for a window of its own, or of one it started", () => {
  expect(startedBy(100, 101, parent)).toBe(true);
  expect(startedBy(101, 101, parent)).toBe(true);
  expect(startedBy(50, 101, parent)).toBe(true);
  expect(startedBy(200, 101, parent)).toBe(false);
  // Never by way of init: everything comes from it.
  expect(startedBy(1, 101, parent)).toBe(false);
  expect(startedBy(100, 999, parent)).toBe(false);
});

test("the app's last word holds while its connection does, and goes with it", () => {
  const { apps, heard } = touch();
  expect(apps.wordOf(TOASTI)).toBeUndefined();
  const toasti = apps.connect(100);
  expect(toasti?.receive(line(TOASTI, "steps"))).toBe(true);
  expect(toasti?.receive(line(TOASTI, "pointer"))).toBe(true);
  expect(toasti?.receive(line(TOASTI, "steps"))).toBe(true);
  expect(apps.wordOf(TOASTI)).toBe("steps");
  expect(apps.wordOf("dev.dashi.files")).toBeUndefined();
  expect(apps.wordOf(undefined)).toBeUndefined();
  toasti?.gone();
  expect(heard).toEqual(["steps", "pointer", "steps", "nothing"]);
});

test("another program's word for the app is not heard, nor one for a window nobody can vouch for", () => {
  const { apps, live } = touch();
  apps.connect(200)?.receive(line(TOASTI, "steps"));
  expect(apps.wordOf(TOASTI)).toBeUndefined();
  // The app itself, before its window is there, and for a window whose process the compositor doesn't know.
  const toasti = apps.connect(100);
  toasti?.receive(line(TOASTI, "steps"));
  live.windows = [];
  expect(apps.wordOf(TOASTI)).toBeUndefined();
  live.windows = [{ appId: TOASTI, pid: null }];
  expect(apps.wordOf(TOASTI)).toBeUndefined();
  live.windows = [HOST_WINDOW];
  expect(apps.wordOf(TOASTI)).toBe("steps");
  // It may not speak for another app's window either.
  toasti?.receive(line("dev.dashi.files", "pointer"));
  live.windows = [HOST_WINDOW, { appId: "dev.dashi.files", pid: 200 }];
  expect(apps.wordOf("dev.dashi.files")).toBeUndefined();
});

test("a line that is no word, one too long, a flood and too many connections are cut off", () => {
  const { apps } = touch();
  const one = apps.connect(100);
  one?.receive(line(TOASTI, "steps"));
  expect(one?.receive(new TextEncoder().encode("hello\n"))).toBe(false);
  expect(apps.connect(100)?.receive(new TextEncoder().encode("x".repeat(MAX_LINE + 1)))).toBe(false);
  const flood = apps.connect(100);
  let kept = true;
  for (let sent = 0; sent <= MAX_RATE && kept; sent += 1) kept = flood?.receive(line(TOASTI, "pointer")) === true;
  expect(kept).toBe(false);
  // A line in pieces is still a line.
  const slow = apps.connect(100);
  const whole = line(TOASTI, "steps");
  expect(slow?.receive(whole.subarray(0, 9))).toBe(true);
  expect(slow?.receive(whole.subarray(9))).toBe(true);
  const { apps: full } = touch();
  for (let held = 0; held < MAX_SPEAKERS; held += 1) expect(full.connect(100)).not.toBeNull();
  expect(full.connect(100)).toBeNull();
});

test("the socket is the person's alone, and a line on it is heard from the process the kernel names", async () => {
  const dir = mkdtempSync(join(tmpdir(), "dashi-tv-"));
  const path = join(dir, APP_TOUCH_SOCKET);
  const apps = new AppTouch({ path, windows: () => [HOST_WINDOW], parent, peer: () => 100 });
  try {
    expect(statSync(path).mode & 0o777).toBe(0o600);
    const socket = await Bun.connect({ unix: path, socket: { data() {} } });
    socket.write(line(TOASTI, "steps"));
    await until(() => apps.wordOf(TOASTI) === "steps");
    socket.end();
    await until(() => apps.wordOf(TOASTI) === undefined);
    // A peer the kernel can't name is not let in.
    const nobody = new AppTouch({ path: join(dir, "other.sock"), windows: () => [HOST_WINDOW], parent, peer: () => null });
    let closed = false;
    await Bun.connect({ unix: join(dir, "other.sock"), socket: { data() {}, close: () => void (closed = true) } });
    await until(() => closed);
    nobody.close();
  } finally {
    apps.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the app in front has the say once it has said a word; until then, and for every other, the app decides it", async () => {
  const toasti = { id: 7, appId: TOASTI, state: "normal", pid: 101 };
  const viewer = { id: 5, appId: "viewer", state: "normal", pid: 300 };
  const live = { windows: [toasti] as { appId: string; pid: number | null }[] };
  const apps = new AppTouch({ path: null, windows: () => live.windows, parent });
  const { tv, said, put } = television([toasti], false, apps);
  await tv.begin();
  // A browser is another app: a pointer, until it says its own screen shows.
  expect(said).toEqual(["pointer", "arrow"]);
  const browser = apps.connect(100);
  browser?.receive(line(TOASTI, "steps"));
  expect(said.slice(2)).toEqual(["steps", "no arrow"]);
  browser?.receive(line(TOASTI, "pointer"));
  expect(said.slice(4)).toEqual(["pointer", "arrow"]);
  browser?.receive(line(TOASTI, "steps"));
  expect(said.slice(6)).toEqual(["steps", "no arrow"]);
  // Its word is about its own window: a viewer it opened over itself is another app, and has a pointer.
  live.windows = [viewer, toasti];
  await put([viewer, toasti]);
  expect(said.slice(8)).toEqual(["pointer", "arrow"]);
  live.windows = [toasti];
  await put([toasti]);
  expect(said.slice(10)).toEqual(["steps", "no arrow"]);
  // It went (it crashed, or closed): what it said goes with it.
  browser?.gone();
  expect(said.slice(12)).toEqual(["pointer", "arrow"]);
});
