import { expect, spyOn, test } from "bun:test";
import type { NativeHostOptions, NativeHostTransport, NativeWindowOptions } from "@mirinjs/metal";

import { WarmHost, windowFor } from "../src/shared/metal/host.ts";

function fakeHosts() {
  const spawned: {
    options: NativeHostOptions;
    opened: NativeWindowOptions[];
    close: () => void;
  }[] = [];
  const spawn = (_binary: string, options: NativeHostOptions): NativeHostTransport => {
    const closers: (() => void)[] = [];
    const record = {
      options,
      opened: [] as NativeWindowOptions[],
      close: () => {
        for (const closer of closers) closer();
      },
    };
    spawned.push(record);
    return {
      send() {},
      hide() {},
      onEvent() {},
      onClose: (listener) => closers.push(listener),
      onExit() {},
      simulate() {},
      close() {},
      onToplevel() {},
      toplevel() {},
      unlock() {},
      setTitle() {},
      setSize() {},
      setMinSize() {},
      setExclusiveZone() {},
      setReduceMotion() {},
      setCaretBlink() {},
      open: (window) => record.opened.push(window),
    };
  };
  return { spawned, spawn };
}

test("a host that knows deferred windows is kept warm and opened on demand", async () => {
  const { spawned, spawn } = fakeHosts();
  const warm = new WarmHost("/host", async () => true, spawn);
  expect(await warm.ready()).toBe(true);
  expect(spawned).toHaveLength(1);
  expect(spawned[0]?.options.deferred).toBe(true);
  const host = warm.take({ title: "Launcher", width: 640, height: 120 });
  expect(host).not.toBeNull();
  expect(spawned[0]?.opened).toEqual([{ title: "Launcher", width: 640, height: 120 }]);
  // Taken: none until the next one warms.
  expect(warm.take({ title: "Menu" })).toBeNull();
  warm.stop();
});

test("an older host is never kept warm", async () => {
  const { spawned, spawn } = fakeHosts();
  const warm = new WarmHost("/old-host", async () => false, spawn);
  expect(await warm.ready()).toBe(false);
  expect(spawned).toHaveLength(0);
  expect(warm.take({ title: "Launcher" })).toBeNull();
});

test("a warm host that dies is not handed out", async () => {
  const { spawned, spawn } = fakeHosts();
  const warm = new WarmHost("/host", async () => true, spawn);
  await warm.ready();
  spawned[0]?.close();
  expect(warm.take({ title: "Launcher" })).toBeNull();
  warm.stop();
});

test("a warm host's window takes the least size only when the host's open takes one", () => {
  const settings = {
    title: "System Settings",
    appId: "dev.dashi.settings",
    width: 920,
    height: 640,
    minWidth: 744,
    minHeight: 300,
    titleBar: "unified" as const,
  };
  expect(windowFor(settings, true)).toMatchObject({ minWidth: 744, minHeight: 300, width: 920, height: 640 });
  // A host from before refuses an open line with minWidth in it: no window at all.
  expect(windowFor(settings, false)).not.toHaveProperty("minWidth");
  expect(windowFor(settings, false)).not.toHaveProperty("minHeight");
  // Only both, never one.
  expect(windowFor({ ...settings, minHeight: undefined }, true)).not.toHaveProperty("minWidth");
});

test("loading the overlays starts no host: only the shell keeps one warm (D1340)", async () => {
  const spawn = spyOn(Bun, "spawn");
  try {
    // A fresh copy of the file, as dashi-mcp loads it through the agents' tools: no host, not even the grep for one.
    await import(`../src/overlay.tsx?fresh=${Date.now()}`);
    expect(spawn).not.toHaveBeenCalled();
  } finally {
    spawn.mockRestore();
  }
});
