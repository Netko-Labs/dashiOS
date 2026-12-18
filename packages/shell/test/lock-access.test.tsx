/**
 * The lock's Accessibility bead (LK-4, D1164): reaching to sign in, it comes beside power, and its rows change the
 * person's own settings (the host's writer), so a person who can't read the lock can make it readable first.
 */

import { afterEach, expect, test } from "bun:test";
import type { NativeEvent } from "@mirinjs/metal";
import { key, type LockRun, renderLock } from "./support/lock.tsx";
import { fakeClockEachTest, settle } from "./support/time.ts";

const clock = fakeClockEachTest(new Date(2026, 11, 1, 9, 41));
let run: LockRun | null = null;

afterEach(() => {
  run?.unmount();
  run = null;
});

async function frames(ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 16) {
    clock.advance(16);
    await settle();
  }
}

test("reaching, the bead is beside power; its rows write the person's Text size and switches", async () => {
  const changes: unknown[] = [];
  run = await renderLock({
    access: (change) => changes.push(change),
    look: { access: { textSize: 1.3, increaseContrast: true, reduceTransparency: false, reduceMotion: false } },
  });
  expect(run.root.nodeId("login-access")).toBeUndefined();
  await run.emit(key(run.node("lock-screen"), "a", "a"));
  await frames(320);
  await run.emit({ type: "press", nodeId: run.node("login-access") } as NativeEvent);
  for (const row of ["text-size", "increaseContrast", "reduceTransparency", "reduceMotion"]) expect(run.root.nodeId(`login-access-${row}`)).toBeDefined();
  expect(run.last()).toContain("Larger");
  await run.emit({ type: "press", nodeId: run.node("login-access-text-size") } as NativeEvent);
  await run.emit({ type: "press", nodeId: run.node("login-access-increaseContrast") } as NativeEvent);
  await run.emit({ type: "press", nodeId: run.node("login-access-reduceMotion") } as NativeEvent);
  expect(changes).toEqual([{ textSize: 1.5 }, { increaseContrast: false }, { reduceMotion: true }]);
});

test("without a writer there is no bead: power alone", async () => {
  run = await renderLock();
  await run.emit(key(run.node("lock-screen"), "a", "a"));
  await frames(320);
  expect([run.root.nodeId("login-power") !== undefined, run.root.nodeId("login-access")]).toEqual([true, undefined]);
});
