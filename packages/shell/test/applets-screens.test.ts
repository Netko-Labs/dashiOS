import { expect, test } from "bun:test";
import { parseManifest } from "@dashi/applet";
import { AppletConnection } from "../src/applets/lib/connection.ts";
import type { AppletContext } from "../src/applets/lib/connection-context.ts";
import { AppletScreens, mayHearScreens, screenModes } from "../src/applets/lib/screens.ts";
import { WithheldStore } from "../src/applets/lib/withheld.ts";
import { type Output, outputsOf } from "../src/compositor/index.ts";
import { ExtrasStore } from "../src/extras/index.ts";
import { settle } from "./support/time.ts";

const MANIFEST = {
  id: "dev.netko.asus-display",
  name: "ASUS Display",
  version: "0.1.0",
  dashi: ">=0.10",
  entry: "src/main.tsx",
  summary: "Picture, input and sound for ASUS monitors.",
  author: { name: "Alex Kim" },
  permissions: ["hardware.displays"],
};

const DP2 = { name: "DP-2", make: "ASUS", model: "XG27JCEG", scale: 2, mode: { width: 5120, height: 2880, refreshMhz: 74971 } };
const EDP = { name: "eDP-1", scale: 1.75, mode: { width: 2880, height: 1800, refreshMhz: 120000 } };
const OFF = { name: "HDMI-A-1", enabled: false, mode: { width: 1920, height: 1080, refreshMhz: 60000 } };

const outputs = (list: unknown[]): Output[] => outputsOf({ outputs: list });

test("the wire's screens: what shows, its hertz to two places, the laptop's own panel marked", () => {
  expect(screenModes(outputs([DP2, EDP, OFF]))).toEqual([
    { output: "DP-2", width: 5120, height: 2880, refreshHz: 74.97, scale: 2, builtIn: false },
    { output: "eDP-1", width: 2880, height: 1800, refreshHz: 120, scale: 1.75, builtIn: true },
  ]);
});

test("only a manifest that reaches the monitors hears them", () => {
  const parsed = (permissions: string[]) => {
    const manifest = parseManifest({ ...MANIFEST, permissions });
    if ("error" in manifest) throw new Error(manifest.error);
    return manifest;
  };
  expect(mayHearScreens(parsed(["hardware.displays"]))).toBe(true);
  expect(mayHearScreens(parsed(["hardware.power"]))).toBe(false);
  expect(mayHearScreens(null)).toBe(false);
});

function compositor(first: unknown[]) {
  let list = first;
  const listeners = new Set<(event: { event: string }) => void>();
  return {
    outputs: async () => outputs(list),
    on: (listener: (event: { event: string }) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    change(next: unknown[]) {
      list = next;
      for (const listener of listeners) listener({ event: "outputs-changed" });
    },
    listening: () => listeners.size,
  };
}

function harness(extra: Partial<AppletContext>) {
  const written: Array<Record<string, unknown>> = [];
  const wire = {
    write: (data: Uint8Array) => {
      for (const line of new TextDecoder().decode(data).split("\n")) if (line) written.push(JSON.parse(line));
      return data.byteLength;
    },
    terminate: () => {},
  };
  const conn = new AppletConnection(4242, wire, { extras: new ExtrasStore(), ...extra });
  const send = (message: unknown) => conn.receive(new TextEncoder().encode(`${JSON.stringify(message)}\n`));
  const screens = () => written.filter((message) => message.type === "screens");
  return { conn, send, screens };
}

test("a version 7 hello with hardware.displays hears the screens, and again when they change", async () => {
  const fake = compositor([DP2, EDP]);
  // The context's compositor type is the shell's whole client; the fake has the two methods AppletScreens uses.
  const { conn, send, screens } = harness({ screens: new AppletScreens(fake as never) });
  send({ type: "hello", protocol: 7, manifest: MANIFEST });
  await settle();
  expect(screens()).toEqual([{ type: "screens", screens: screenModes(outputs([DP2, EDP])) }]);
  fake.change([{ ...DP2, mode: { width: 2560, height: 1440, refreshMhz: 60000 } }]);
  await settle();
  expect(screens().at(-1)).toEqual({ type: "screens", screens: [expect.objectContaining({ width: 2560, refreshHz: 60 })] });
  // The same screens again aren't news.
  fake.change([{ ...DP2, mode: { width: 2560, height: 1440, refreshMhz: 60000 } }]);
  await settle();
  expect(screens()).toHaveLength(2);
  conn.closedBySocket();
  expect(fake.listening()).toBe(0);
});

test("an older hello, or no hardware.displays, hears nothing; taken back, it stops", async () => {
  const fake = compositor([DP2]);
  const older = harness({ screens: new AppletScreens(fake as never) });
  older.send({ type: "hello", protocol: 6, manifest: MANIFEST });
  const without = harness({ screens: new AppletScreens(fake as never) });
  without.send({ type: "hello", protocol: 7, manifest: { ...MANIFEST, permissions: ["hardware.power"] } });
  await settle();
  expect(older.screens()).toEqual([]);
  expect(without.screens()).toEqual([]);

  const withheld = new WithheldStore();
  const held = harness({ screens: new AppletScreens(fake as never), withheld });
  held.send({ type: "hello", protocol: 7, manifest: MANIFEST });
  await settle();
  expect(held.screens()).toHaveLength(1);
  withheld.set(MANIFEST.id, ["hardware.displays"]);
  fake.change([EDP]);
  await settle();
  expect(held.screens()).toHaveLength(1);
});
