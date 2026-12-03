// The menu bars' row follows the text size at once (D1252): a bar whose host takes mirin's `exclusiveZone` line is
// resized across its screen and its zone moved with it; one whose host doesn't keeps its row until the next login.
import { expect, test } from "bun:test";
import type { NativeEvent } from "@mirinjs/metal";
import { type BarHost, BarRows } from "../src/boot/lib/bar-rows.ts";
import { outputsOf } from "../src/compositor/outputs.ts";
import { settle } from "./support/time.ts";

const output = (name: string, x: number, width: number) => {
  const frame = { x, y: 0, width, height: 900 };
  return { name, mode: { width, height: 900, refreshMhz: 60_000 }, scale: 1, frame, usable: frame };
};
const OUTPUTS = outputsOf({ outputs: [output("eDP-1", 0, 1440), output("DP-1", 1440, 1920)] });

/** A bar's host: it says what it can when told to, and keeps what it was asked. */
function fakeHost() {
  const listeners: ((event: NativeEvent) => void)[] = [];
  const closers: (() => void)[] = [];
  const asked: string[] = [];
  const host: BarHost = {
    onEvent: (listener) => void listeners.push(listener),
    onClose: (listener) => void closers.push(listener),
    setSize: (width, height) => void asked.push(`size ${width}×${height}`),
    setExclusiveZone: (zone) => void asked.push(`zone ${zone}`),
  };
  const says = (zone: boolean) => {
    for (const listener of listeners) listener({ type: "protocol", nodeId: "root", patches: 1, ...(zone ? { exclusiveZone: true } : {}) });
  };
  const close = () => {
    for (const closer of closers) closer();
  };
  return { host, asked, says, close };
}

function rows(start = 1) {
  let size = start;
  const bars = new BarRows({ textSize: () => size, outputs: async () => OUTPUTS });
  return { bars, set: (next: number) => (size = next) };
}

test("a bar opens at the text size's row and follows a change at once: its size across its screen, then its zone", async () => {
  const { bars, set } = rows(1);
  expect(bars.height()).toBe(28);
  const laptop = fakeHost();
  const monitor = fakeHost();
  bars.note(laptop.host, "eDP-1");
  bars.note(monitor.host, "DP-1");
  laptop.says(true);
  monitor.says(true);
  await settle();
  expect(laptop.asked).toEqual([]);
  set(1.5);
  await bars.follow();
  expect(laptop.asked).toEqual(["size 1440×42", "zone 42"]);
  expect(monitor.asked).toEqual(["size 1920×42", "zone 42"]);
  // The same size again asks nothing more.
  await bars.follow();
  expect(laptop.asked).toHaveLength(2);
  set(1);
  await bars.follow();
  expect(laptop.asked.slice(2)).toEqual(["size 1440×28", "zone 28"]);
});

test("a host that doesn't take the zone line keeps the row it opened with (an older mirin: the next login)", async () => {
  const { bars, set } = rows(1);
  const old = fakeHost();
  bars.note(old.host, "eDP-1");
  old.says(false);
  set(1.3);
  await bars.follow();
  expect(old.asked).toEqual([]);
});

test("a size changed while a bar's host starts is taken when the host says it can; a bar with no screen name spans the first", async () => {
  const { bars, set } = rows(1);
  const blind = fakeHost();
  bars.note(blind.host, undefined);
  set(1.15);
  await bars.follow();
  expect(blind.asked).toEqual([]);
  blind.says(true);
  await settle();
  expect(blind.asked).toEqual(["size 1440×32", "zone 32"]);
});

test("a bar that closed is forgotten, and a quick second change wins over the first", async () => {
  const { bars, set } = rows(1);
  const gone = fakeHost();
  const kept = fakeHost();
  bars.note(gone.host, "eDP-1");
  bars.note(kept.host, "DP-1");
  gone.says(true);
  kept.says(true);
  gone.close();
  set(1.5);
  const first = bars.follow();
  set(1.3);
  await Promise.all([first, bars.follow()]);
  expect(gone.asked).toEqual([]);
  expect(kept.asked).toEqual(["size 1920×36", "zone 36"]);
});
