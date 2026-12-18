import { expect, test } from "bun:test";
import { isShellHost, prioritizeUi } from "../src/boot/lib/priority.ts";
import type { CallSpec } from "../src/shared/dbus/index.ts";
import { HostRegistry } from "../src/shared/metal/index.ts";
import { fakeClockEachTest, flush, settle } from "./support/time.ts";

fakeClockEachTest();

const above = { compositor: 40, nested: false };
const binary = "/usr/libexec/dashi/mirin-metal-host";

test("only the exact host binary running as a direct child in the shell group qualifies", () => {
  const stat = "70 (mirin ) host) S 50 50 50 0 -1";
  expect(isShellHost(50, binary, binary, stat)).toBe(true);
  expect(isShellHost(50, binary, "/tmp/mirin-metal-host", stat)).toBe(false);
  expect(isShellHost(50, binary, binary, "70 (host) S 50 70 70")).toBe(false);
  expect(isShellHost(50, binary, binary, "70 (host) S 51 50 50")).toBe(false);
  expect(isShellHost(50, binary, binary, "")).toBe(false);
});

function setup() {
  const calls: CallSpec[] = [];
  const registry = new HostRegistry();
  const state = { scans: 0, connections: 0, pids: [70, 71], denied: false };
  const deps = {
    hosts: registry,
    link: {
      bus: async () => {
        state.connections++;
        return {
          call: async (spec: CallSpec) => {
            calls.push(spec);
            if (state.denied) throw new Error("not permitted");
            return [];
          },
        };
      },
    },
    children: async () => {
      state.scans++;
      return state.pids;
    },
    nice: (pid: number) => (pid === 71 ? 10 : 0),
  };
  const spawn = () => registry.note({ onEvent() {}, onClose() {}, setReduceMotion() {}, setCaretBlink() {} });
  return { deps, state, spawn, calls };
}

test("the two main threads first, then new shell hosts together, preserving explicit priorities and never polling", async () => {
  const { deps, state, spawn, calls } = setup();
  const close = prioritizeUi(above, deps);
  await flush();
  expect(calls.map((call) => call.body)).toEqual([
    [40, 40, -8],
    [process.pid, process.pid, -8],
  ]);
  expect(calls[0]).toEqual({
    destination: "org.freedesktop.RealtimeKit1",
    path: "/org/freedesktop/RealtimeKit1",
    interface: "org.freedesktop.RealtimeKit1",
    member: "MakeThreadHighPriorityWithPID",
    signature: "tti",
    body: [40, 40, -8],
  });
  spawn();
  spawn();
  await settle(10_000);
  expect(state.scans).toBe(1);
  expect(calls.slice(2).map((call) => call.body)).toEqual([[70, 70, -8]]);
  state.pids = [70, 72];
  spawn();
  await settle(1000);
  expect(calls.slice(3).map((call) => call.body)).toEqual([[72, 72, -8]]);
  spawn();
  close();
  spawn();
  await settle(1000);
  expect(state.scans).toBe(2);
});

test("a nested desktop, an unknown compositor, or a missing bus leaves priorities alone", async () => {
  const { deps, state, calls } = setup();
  prioritizeUi({ compositor: null, nested: false }, deps)();
  prioritizeUi({ ...above, nested: true }, deps)();
  expect(state.connections).toBe(0);
  const close = prioritizeUi(above, {
    ...deps,
    link: {
      bus: async () => {
        throw new Error("offline");
      },
    },
  });
  await settle(1000);
  expect(calls).toEqual([]);
  expect(state.scans).toBe(0);
  close();
});

test("a refusal is final and a shutdown while connecting makes no requests", async () => {
  const { deps, state, spawn, calls } = setup();
  prioritizeUi(above, deps)();
  await flush();
  expect(calls).toEqual([]);
  state.denied = true;
  const close = prioritizeUi(above, deps);
  await flush();
  spawn();
  await settle(5000);
  expect(calls).toHaveLength(2);
  expect(state.scans).toBe(0);
  close();
});

test("hosts leave room for audio even with many screens and windows opening in quick succession", async () => {
  const { deps, state, spawn, calls } = setup();
  state.pids = Array.from({ length: 20 }, (_, i) => i + 100);
  const close = prioritizeUi(above, deps);
  await settle(1000);
  expect(calls).toHaveLength(2 + 6);
  state.pids = [201, 202, 203, 204];
  spawn();
  await settle(1000);
  expect(calls).toHaveLength(2 + 8);
  await settle(20_000);
  expect(state.scans).toBe(2);
  spawn();
  await settle(1000);
  expect(calls.slice(-2).map((call) => call.body)).toEqual([
    [203, 203, -8],
    [204, 204, -8],
  ]);
  close();
});
