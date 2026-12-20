/**
 * The TV's Settings › Bluetooth (docs/tv/design.md, "Settings"; decisions.md D1760): the radio, the remote, the
 * person's devices and those in range; nothing leaves the person without the remote they hold.
 */

import { expect, test } from "bun:test";
import type { BluetoothDevice, BluetoothState } from "../src/bluetooth/index.ts";
import { kindOf } from "../src/bluetooth/lib/values.ts";
import { BluetoothPart } from "../src/television/lib/settings/bluetooth.ts";
import type { TextAsk } from "../src/television/lib/settings/network.ts";

const device = (n: number, name: string, kind: BluetoothDevice["kind"], more: Partial<BluetoothDevice> = {}): BluetoothDevice => ({
  path: `/org/bluez/hci0/dev_${n}`,
  name,
  kind,
  paired: true,
  connected: false,
  battery: null,
  signal: null,
  ...more,
});
const REMOTE = device(1, "Siri Remote", "remote", { connected: true, battery: 80 });
const PODS = device(2, "AirPods Pro", "headphones", { connected: true, battery: 82 });
const PAD = device(3, "Gamepad", "controller", { paired: false });

function bluetooth(change: Partial<BluetoothState> = {}) {
  const told: string[] = [];
  const asked: TextAsk[] = [];
  let state: BluetoothState = {
    available: true,
    powered: true,
    discovering: false,
    mine: [REMOTE, PODS],
    nearby: [PAD],
    busy: {},
    failure: null,
    prompt: null,
    ...change,
  };
  const listeners = new Set<() => void>();
  const done = async (what: string) => {
    told.push(what);
    return { ok: true as const };
  };
  const store = {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => state,
    open: () => void told.push("open"),
    refresh: async () => {},
    searchAgain: () => {},
    connect: (each: BluetoothDevice) => done(`connect ${each.name}`),
    disconnect: (each: BluetoothDevice) => done(`disconnect ${each.name}`),
    forget: (each: BluetoothDevice) => done(`forget ${each.name}`),
    pair: (each: BluetoothDevice) => done(`pair ${each.name}`),
    answer: (value: string | null = null) => void told.push(`answer ${value}`),
    decline: () => void told.push("decline"),
  };
  const part = new BluetoothPart({ bluetooth: store, power: async (on) => void told.push(`power ${on}`), askText: (ask) => void asked.push(ask) });
  const line = (id: string) => part.lines().find((each) => each.id === id);
  const set = (next: Partial<BluetoothState>) => {
    state = { ...state, ...next };
    for (const listener of listeners) listener();
  };
  return { part, told, asked, line, set };
}

test("a Siri Remote is known by its Modalias, a controller by its icon", () => {
  expect(kindOf("input-gaming")).toBe("controller");
  expect(kindOf(null, "bluetooth:v004Cp0315d0110")).toBe("remote");
  expect(kindOf("input-keyboard", "usb:v05ACp0250")).toBe("keyboard");
});

test("the radio can't go off while the remote is connected; without it, it switches", () => {
  const { part, told, line, set } = bluetooth();
  expect(line("bt")).toMatchObject({ words: "On", note: "The remote needs it", acts: false });
  expect(line(`bt-remote:${REMOTE.path}`)).toMatchObject({ words: "Connected · 80%", acts: false });
  set({ mine: [PODS] });
  expect(line("bt")).toMatchObject({ words: "On", acts: true });
  expect(line("bt-remote")?.words).toBe("None paired");
  part.step("bt", 1);
  expect(told).toEqual(["power false"]);
  expect(bluetooth({ available: false }).line("bt")).toMatchObject({ words: "Not on this TV", acts: false });
});

test("a remote is forgotten only while another is connected, and only on a second Center", () => {
  const spare = device(4, "Siri Remote 2", "remote", { connected: true });
  const { part, told, line } = bluetooth({ mine: [REMOTE, spare] });
  const id = `bt-remote:${REMOTE.path}`;
  expect(line(id)).toMatchObject({ acts: true, asks: true, note: "Center twice forgets it" });
  part.step(id, 1);
  expect(line(id)?.words).toBe("Center again forgets it");
  expect(told).toEqual([]);
  part.step(id, 1);
  expect(told).toEqual(["forget Siri Remote"]);
});

test("a device of the person's steps Connected, Not connected, Forget, and a second Right forgets it", () => {
  const { part, told, line } = bluetooth();
  const id = `bt-dev:${PODS.path}`;
  expect(line(id)).toMatchObject({ words: "Connected", note: "Battery 82%", steps: ["Connected", "Not connected", "Forget"] });
  part.step(id, 1);
  expect(told).toEqual(["disconnect AirPods Pro"]);
  const away = bluetooth({ mine: [REMOTE, { ...PODS, connected: false }] });
  away.part.step(id, 1);
  expect(away.line(id)).toMatchObject({ words: "Forget", note: "Right again forgets it" });
  away.part.step(id, -1);
  expect(away.line(id)?.words).toBe("Not connected");
  away.part.step(id, -1);
  away.part.step(id, 1);
  away.part.step(id, 1);
  away.part.step(id, 1);
  expect(away.told).toEqual(["connect AirPods Pro", "forget AirPods Pro"]);
});

test("looking and pairing: what is in range pairs with Center, and its questions are lines or the TV's keys", () => {
  const { part, told, asked, line, set } = bluetooth();
  part.step("bt-look", 1);
  part.step(`bt-pair:${PAD.path}`, 1);
  set({ prompt: { kind: "confirm", path: PAD.path, name: "Gamepad", passkey: "123456" } });
  expect(line("bt-yes")).toMatchObject({ name: "Pair Gamepad?", words: "123456" });
  part.step("bt-yes", 1);
  set({ prompt: { kind: "enter-pin", path: PAD.path, name: "Gamepad" } });
  set({ busy: { [PAD.path]: "pairing" } });
  expect(asked).toHaveLength(1);
  expect(asked[0]?.answer("")).toBe("1 to 16 letters or digits");
  expect(asked[0]?.answer("0000")).toBeNull();
  part.step("bt-no", 1);
  expect(told).toEqual(["open", "pair Gamepad", "answer null", "answer 0000", "decline"]);
  expect(line(`bt-pair:${PAD.path}`)?.words).toBe("Pairing…");
});
