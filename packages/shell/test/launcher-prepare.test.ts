import { expect, test } from "bun:test";
import type { NativeHostOptions } from "@mirinjs/metal";
import { launcherRooms, prepareLauncher } from "../src/boot/lib/launcher-view.tsx";
import { fakeCompositor } from "./support/compositor.ts";
import { fakeClockEachTest, settle } from "./support/time.ts";

fakeClockEachTest();

function prepare(session: { hiddenLayers?: boolean; locked?: boolean }) {
  const windows: NativeHostOptions[] = [];
  const host = { isReady: () => true, isShown: () => false, prepare: (options: NativeHostOptions) => windows.push(options) };
  const compositor = fakeCompositor(async () => ({ waylandDisplay: "wayland-1", xwayland: "off", locked: false, ...session }));
  // Single display: chooseScreen intentionally omits the output.
  const rooms = launcherRooms(null, async () => undefined);
  const stop = prepareLauncher(compositor, host, rooms);
  return { windows, stop };
}

test("a single screen gets a hidden launcher after login, even without an explicit output", async () => {
  const { windows, stop } = prepare({ hiddenLayers: true });
  await settle(5000);
  expect(windows).toBeEmpty();
  await settle(1500);
  expect(windows).toHaveLength(1);
  expect(windows[0]?.surface).toMatchObject({ namespace: "dashi.launcher", keyboard: "exclusive" });
  stop();
});

test("an old compositor, a lock or a shutdown never gets a speculative window", async () => {
  const old = prepare({});
  const locked = prepare({ hiddenLayers: true, locked: true });
  const ended = prepare({ hiddenLayers: true });
  ended.stop();
  await settle(6500);
  expect([...old.windows, ...locked.windows, ...ended.windows]).toBeEmpty();
  old.stop();
  locked.stop();
});
