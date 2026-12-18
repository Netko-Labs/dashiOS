import { expect, test } from "bun:test";
import type { NativeHostOptions } from "@mirinjs/metal";
import { Text } from "@mirinjs/metal";
import { useState } from "react";
import { ResidentHost } from "../src/launcher/resident.tsx";
import { fakeHosts } from "./support/resident-host.ts";
import { fakeClockEachTest, settle } from "./support/time.ts";

fakeClockEachTest();

const OPTIONS: NativeHostOptions = { title: "Launcher", width: 620, height: 520, surface: { layer: "overlay", namespace: "dashi.launcher" } };

function Counter({ label }: { label: string }) {
  const [count] = useState(() => Math.random());
  return <Text>{`${label} ${count}`}</Text>;
}

test("one host for the session: each open draws its tree first, then opens; each close hides", async () => {
  const { hosts, spawn } = fakeHosts();
  const frames: number[] = [];
  const resident = new ResidentHost("/host", { supports: async () => true, spawn, onFrame: (ms) => frames.push(ms) });
  expect(await resident.ready()).toBe(true);
  expect(hosts).toHaveLength(1);
  expect(hosts[0]?.options.deferred).toBe(true);
  const host = hosts[0];
  if (!host) throw new Error("no host");

  let closed = 0;
  const first = resident.open(OPTIONS, <Text>first</Text>, () => (closed += 1));
  expect(first).not.toBeNull();
  // The host outlives the window: nothing says it exited.
  expect(first?.exited).toBeUndefined();
  // Shown already: a second open waits its turn (the overlay slot holds one).
  expect(resident.open(OPTIONS, <Text>again</Text>)).toBeNull();
  await settle();
  const opened = host.lines.indexOf("open Launcher");
  const tree = host.lines.findIndex((line) => line.includes("first"));
  expect(tree).toBeGreaterThanOrEqual(0);
  expect(opened).toBeGreaterThan(tree);

  host.emit({ type: "frame", nodeId: "root" });
  expect(frames).toHaveLength(1);
  // One first frame per open.
  host.emit({ type: "frame", nodeId: "root" });
  expect(frames).toHaveLength(1);

  first?.close();
  first?.close();
  expect(closed).toBe(1);
  expect(host.lines.filter((line) => line === "hide")).toHaveLength(1);
  expect(resident.isShown()).toBe(false);

  // A second tap right after: the same host, no new one, a fresh tree.
  const second = resident.open(OPTIONS, <Text>second</Text>);
  await settle();
  expect(hosts).toHaveLength(1);
  expect(host.lines.filter((line) => line === "open Launcher")).toHaveLength(2);
  expect(host.lines.at(-1)).toBe("open Launcher");
  second?.close();
  resident.stop();
});

test("each open starts the launcher afresh", async () => {
  const { hosts, spawn } = fakeHosts();
  const resident = new ResidentHost("/host", { supports: async () => true, spawn });
  await resident.ready();
  const host = hosts[0];
  if (!host) throw new Error("no host");
  const treeText = (): string => [...host.lines].reverse().find((line) => line.startsWith("tree") && line.includes("count")) ?? "";
  resident.open(OPTIONS, <Counter label="count" />)?.close();
  await settle();
  const handle = resident.open(OPTIONS, <Counter label="count" />);
  await settle();
  const one = treeText();
  handle?.close();
  resident.open(OPTIONS, <Counter label="count" />);
  await settle();
  expect(treeText()).not.toBe(one);
  resident.stop();
});

test("a close before the tree was drawn opens nothing", async () => {
  const { hosts, spawn } = fakeHosts();
  const resident = new ResidentHost("/host", { supports: async () => true, spawn });
  await resident.ready();
  resident.open(OPTIONS, <Text>quick</Text>)?.close();
  await settle();
  expect(hosts[0]?.lines.includes("open Launcher")).toBe(false);
  resident.stop();
});

test("a host that dies while shown is a close, and is replaced", async () => {
  const { hosts, spawn } = fakeHosts();
  const resident = new ResidentHost("/host", { supports: async () => true, spawn });
  await resident.ready();
  let closed = 0;
  resident.open(OPTIONS, <Text>shown</Text>, () => (closed += 1));
  await settle();
  hosts[0]?.die();
  expect(closed).toBe(1);
  expect(resident.isReady()).toBe(false);
  expect(resident.open(OPTIONS, <Text>meanwhile</Text>)).toBeNull();
  await settle(1600);
  expect(hosts).toHaveLength(2);
  expect(resident.isReady()).toBe(true);
  resident.stop();
});

test("an older host binary is never resident: the launcher opens as other overlays do", async () => {
  const { hosts, spawn } = fakeHosts();
  const resident = new ResidentHost("/old-host", { supports: async () => false, spawn });
  expect(await resident.ready()).toBe(false);
  expect(hosts).toHaveLength(0);
  expect(resident.open(OPTIONS, <Text>x</Text>)).toBeNull();
});

/** Show once, then close. Further opens can reuse that window. */
async function once(visibility: (visible: boolean) => Promise<unknown>) {
  const { hosts, spawn } = fakeHosts();
  const frames: number[] = [];
  const resident = new ResidentHost("/host", { supports: async () => true, spawn, visibility, onFrame: (ms) => frames.push(ms) });
  await resident.ready();
  const host = hosts[0];
  if (!host) throw new Error("no host");
  const first = resident.open(OPTIONS, <Text>private search</Text>);
  await settle();
  host.emit({ type: "frame", nodeId: "root" });
  first?.close();
  const windowCalls = () => host.lines.filter((line) => !line.startsWith("tree"));
  return { host, resident, paint: host.paint, frames, windowCalls };
}

test("a kept launcher discards the last search and only returns focus after the next paint and remap", async () => {
  const requests: boolean[] = [];
  const show = Promise.withResolvers<void>();
  const { host, resident, paint, frames, windowCalls } = await once(async (visible) => {
    requests.push(visible);
    if (visible) await show.promise;
  });
  await settle();
  expect(host.lines.at(-1)).toContain('"children":[]');
  expect(host.lines.at(-1)).not.toContain("private search");
  const second = resident.open(OPTIONS, <Text>fresh</Text>);
  await settle();
  expect(requests).toEqual([false]);
  expect(host.lines.at(-1)).toContain("fresh");
  paint();
  paint();
  host.emit({ type: "frame", nodeId: "root" });
  expect(requests).toEqual([false, true]);
  expect(frames).toHaveLength(1);
  show.resolve();
  await settle(500);
  expect(frames).toHaveLength(2);
  expect(windowCalls()).toEqual(["open Launcher"]);
  second?.close();
  expect(requests).toEqual([false, true, false]);
  resident.stop();
});

test("a quick tap while hiding cannot reveal an abandoned opening", async () => {
  const requests: boolean[] = [];
  const unmap = Promise.withResolvers<void>();
  const { host, resident, paint, frames, windowCalls } = await once(async (visible) => {
    requests.push(visible);
    if (!visible) await unmap.promise;
  });
  const skipped = resident.open(OPTIONS, <Text>skipped</Text>);
  await settle();
  skipped?.close();
  resident.open(OPTIONS, <Text>current</Text>);
  unmap.resolve();
  await settle();
  expect(host.lines.join()).not.toContain("skipped");
  expect(requests).toEqual([false]);
  paint();
  await settle();
  expect(requests).toEqual([false, true]);
  expect(frames).toHaveLength(2);
  expect(windowCalls()).toEqual(["open Launcher"]);
  resident.stop();
});

test("a changed placement or unavailable compositor falls back to a new native window", async () => {
  for (const reason of ["screen", "old", "silent", "paint", "remap"]) {
    const { resident, host, frames, windowCalls, paint } = await once(async (visible) => {
      if (reason === "old" || (reason === "remap" && visible)) throw new Error("unavailable");
      if (reason === "silent") await new Promise<void>(() => {});
    });
    const options = reason === "screen" ? { ...OPTIONS, surface: { ...OPTIONS.surface, output: "DP-2" } } : OPTIONS;
    resident.open(options, <Text>new field</Text>);
    await settle();
    if (reason === "remap") paint();
    await settle(500);
    expect(windowCalls()).toEqual(["open Launcher", "hide", "open Launcher"]);
    expect(frames).toHaveLength(1);
    host.emit({ type: "frame", nodeId: "root" });
    expect(frames).toHaveLength(2);
    resident.stop();
  }
});

test("a late remap cannot hand the keyboard to a closed launcher or its replacement", async () => {
  const pending = Promise.withResolvers<void>();
  const { resident, host, frames, windowCalls, paint } = await once(async (visible) => {
    if (visible) await pending.promise;
  });
  const second = resident.open(OPTIONS, <Text>second</Text>);
  await settle();
  paint();
  second?.close();
  resident.open(OPTIONS, <Text>third</Text>);
  await settle();
  pending.resolve();
  await settle(500);
  expect(frames).toHaveLength(1);
  expect(windowCalls()).toEqual(["open Launcher", "hide", "open Launcher"]);
  host.emit({ type: "frame", nodeId: "root" });
  expect(frames).toHaveLength(2);
  resident.stop();
});

test("a tap during preparation waits for a real search tree before showing or taking keys", async () => {
  const { hosts, spawn } = fakeHosts();
  const requests: boolean[] = [];
  const frames: number[] = [];
  const resident = new ResidentHost("/host", {
    supports: async () => true,
    spawn,
    visibility: async (visible) => requests.push(visible),
    onFrame: (ms) => frames.push(ms),
  });
  await resident.ready();
  await settle();
  const host = hosts[0];
  if (!host) throw new Error("no host");
  resident.prepare(OPTIONS, <Text>sample</Text>);
  await settle();
  expect(host.lines.at(-2)).toContain("sample");
  expect(host.windows[0]?.surface).toMatchObject({ namespace: "hidden:dashi.launcher" });
  expect(resident.isShown()).toBe(false);
  resident.open(OPTIONS, <Text>first tap</Text>);
  host.emit({ type: "frame", nodeId: "root" });
  await settle();
  expect(frames).toBeEmpty();
  expect(requests).toBeEmpty();
  host.paint();
  await settle();
  expect(requests).toEqual([true]);
  expect(host.windows).toHaveLength(1);
  expect(frames).toHaveLength(1);
  resident.stop();
});

test("a late preparation cannot replace a showing. A missed frame releases a waiting tap", async () => {
  const { hosts, spawn } = fakeHosts();
  const requests: boolean[] = [];
  const resident = new ResidentHost("/host", { supports: async () => true, spawn, visibility: async (visible) => requests.push(visible) });
  await resident.ready();
  const host = hosts[0];
  if (!host) throw new Error("no host");
  resident.prepare(OPTIONS, <Text>sample</Text>);
  await settle();
  resident.open(OPTIONS, <Text>real</Text>);
  await settle(300);
  expect(host.windows.map((window) => window.surface)).toEqual([{ layer: "overlay", namespace: "hidden:dashi.launcher" }, OPTIONS.surface]);
  expect(host.lines.at(-2)).toContain("real");
  host.emit({ type: "frame", nodeId: "root" });
  resident.prepare(OPTIONS, <Text>late sample</Text>);
  await settle();
  expect(host.lines.join("")).not.toContain("late sample");
  expect(requests).toBeEmpty();
  resident.stop();
});
