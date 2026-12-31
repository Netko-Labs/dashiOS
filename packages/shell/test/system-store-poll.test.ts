/**
 * The menu bar's network on battery: read once a minute instead of every 10 s, back to every 10 s on the
 * charger, and `nmcli monitor` still says at once when it changes (D1345). Wired or offline it isn't
 * polled at all: only a Wi-Fi signal changes between reads (D1838).
 */

import { expect, test } from "bun:test";
import type { Battery } from "../src/system/battery.ts";
import type { Network } from "../src/system/network.ts";
import { INTERVALS, NETWORK_ON_BATTERY_MS, SystemStore } from "../src/system/store.ts";
import { fakeClockEachTest } from "./support/time.ts";

const clock = fakeClockEachTest();

const WIFI: Network = { kind: "wifi", ssid: "Casa", signal: 70, bars: 3 };

/** A store whose battery is `battery.now` and network `network.now`, counting its network reads, with monitors the test fires. */
function machine(network: { now: Network | null } = { now: WIFI }) {
  const battery: { now: Battery | null } = { now: { percent: 80, state: "discharging" } };
  const counts = { battery: 0, network: 0 };
  let networkChanged = () => {};
  let powerChanged = () => {};
  const store = new SystemStore(
    {
      battery: async () => {
        counts.battery++;
        return battery.now;
      },
      network: async () => {
        counts.network++;
        return network.now;
      },
      volume: async () => null,
    },
    (onEvent) => {
      networkChanged = onEvent;
      return () => {};
    },
    (onEvent) => {
      powerChanged = onEvent;
      return () => {};
    },
  );
  return { store, battery, network, counts, networkChanged: () => networkChanged(), powerChanged: () => powerChanged() };
}

test("on battery the network is read once a minute, on the charger every 10 s", async () => {
  const { store, battery, counts, powerChanged } = machine();
  store.start();
  await clock.advance(0);
  expect(counts.network).toBe(1);
  // A minute on battery: one more read, not six.
  await clock.advance(NETWORK_ON_BATTERY_MS, INTERVALS.network);
  expect(counts.network).toBe(2);
  // The charger goes in: the kernel says so, and the network is read every 10 s again.
  battery.now = { percent: 80, state: "charging" };
  powerChanged();
  await clock.advance(500);
  const plugged = counts.network;
  await clock.advance(INTERVALS.network * 3, INTERVALS.network);
  expect(counts.network).toBe(plugged + 3);
  // And out again: once a minute.
  battery.now = { percent: 80, state: "discharging" };
  powerChanged();
  await clock.advance(500);
  const unplugged = counts.network;
  await clock.advance(NETWORK_ON_BATTERY_MS, INTERVALS.network);
  expect(counts.network).toBe(unplugged + 1);
  // Stopped, nothing is read again. Not `clock.pending()`: that counts every fake timer in the process, and Bun runs
  // every test file in one, so an earlier file's late work that sets a timer during this test was counted too (D1792).
  store.stop();
  const stopped = { ...counts };
  await clock.advance(NETWORK_ON_BATTERY_MS * 2, INTERVALS.network);
  expect(counts).toEqual(stopped);
});

test("on battery a change NetworkManager reports is read at once", async () => {
  const { store, counts, networkChanged } = machine();
  store.start();
  await clock.advance(0);
  const before = counts.network;
  networkChanged();
  await clock.advance(500);
  expect(counts.network).toBe(before + 1);
  store.stop();
});

test("wired or offline the network is read only when NetworkManager says it changed; on Wi-Fi the poll comes back", async () => {
  const { store, network, counts, networkChanged, powerChanged } = machine({ now: { kind: "wired" } });
  store.start();
  await clock.advance(0);
  powerChanged();
  await clock.advance(INTERVALS.network * 6, INTERVALS.network);
  expect(counts.network).toBe(1);
  network.now = WIFI;
  networkChanged();
  await clock.advance(500);
  expect(counts.network).toBe(2);
  await clock.advance(NETWORK_ON_BATTERY_MS, INTERVALS.network);
  expect(counts.network).toBe(3);
  network.now = { kind: "offline" };
  networkChanged();
  await clock.advance(500);
  const offline = counts.network;
  await clock.advance(NETWORK_ON_BATTERY_MS * 2, INTERVALS.network);
  expect(counts.network).toBe(offline);
  store.stop();
});

test("a network read that failed is tried again without an event, at the start and on Wi-Fi", async () => {
  const { store, network, battery } = machine({ now: null });
  battery.now = null;
  store.start();
  await clock.advance(0);
  network.now = WIFI;
  await clock.advance(INTERVALS.network);
  expect(store.getSnapshot().network).toEqual(WIFI);
  network.now = null;
  await clock.advance(INTERVALS.network);
  expect(store.getSnapshot().network).toBeNull();
  network.now = WIFI;
  await clock.advance(INTERVALS.network);
  expect(store.getSnapshot().network).toEqual(WIFI);
  store.stop();
});
