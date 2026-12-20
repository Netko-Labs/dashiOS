/** A TV locks a while after its screen turns off, as chosen (television/lib/lock-after.ts; decisions.md D1763). */

import { expect, test } from "bun:test";
import { LockAfter } from "../src/television/lib/lock-after.ts";
import { computerModel } from "../src/television/lib/settings/about.ts";

function locking(after: number | undefined) {
  const state = { locked: false, locks: 0, timers: [] as { run: () => void; ms: number; cancelled: boolean }[] };
  const lockAfter = new LockAfter({
    after: () => after,
    lock: () => {
      state.locks++;
      state.locked = true;
    },
    locked: () => state.locked,
    setTimer: (run, ms) => {
      const timer = { run, ms, cancelled: false };
      state.timers.push(timer);
      return () => {
        timer.cancelled = true;
      };
    },
  });
  return { lockAfter, state };
}

test("never, at once, or after the wait unless the screen came back first", () => {
  const never = locking(undefined);
  never.lockAfter.blanked(true);
  expect([never.state.locks, never.state.timers.length]).toEqual([0, 0]);
  const atOnce = locking(0);
  atOnce.lockAfter.blanked(true);
  expect(atOnce.state.locks).toBe(1);
  const later = locking(900);
  later.lockAfter.blanked(true);
  expect(later.state.timers[0]?.ms).toBe(900_000);
  later.lockAfter.blanked(false);
  expect(later.state.timers[0]?.cancelled).toBe(true);
  later.lockAfter.blanked(true);
  later.state.timers[1]?.run();
  expect(later.state.locks).toBe(1);
});

test("the computer's name from its device tree, else its firmware's vendor and product", () => {
  const files = (map: Record<string, string>) => (path: string) => map[path] ?? null;
  expect(computerModel(files({ "/proc/device-tree/model": "Apple Mac mini (M2, 2023)" }))).toBe("Apple Mac mini (M2, 2023)");
  expect(computerModel(files({ "/sys/class/dmi/id/product_name": "ThinkPad X1", "/sys/class/dmi/id/sys_vendor": "LENOVO" }))).toBe("LENOVO ThinkPad X1");
  expect(computerModel(files({ "/sys/class/dmi/id/product_name": "Framework Laptop", "/sys/class/dmi/id/sys_vendor": "Framework" }))).toBe("Framework Laptop");
  expect(computerModel(files({}))).toBeNull();
});
