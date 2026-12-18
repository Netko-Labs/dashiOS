import { expect, test } from "bun:test";
import { type NativeEvent, type NativeTransport, render, View } from "@mirinjs/metal";
import { type Clocks, clockArguments, clockReply, type clockTool, parseClocks } from "../src/graphics/clock-offsets.ts";
import { ClockPanel } from "../src/settings-app/lib/panes/clock-panel.tsx";
import { settle } from "./support/time.ts";

const data: Clocks = { id: "GPU-00000123-4321-5678-abcd-f0123456789a", graphics: { min: -100, max: 100, current: 0 }, memory: null };

test("clocks are validated and the helper only receives one supported change with the previous offset and device identity", () => {
  expect(parseClocks(JSON.stringify(data))).toEqual(data);
  for (const graphics of [
    null,
    { min: -20, max: 10, current: 11 },
    { min: 1, max: 20, current: 5 },
    { min: -2.5, max: 20, current: 0 },
    { min: -50, max: 40, current: "0" },
    { min: 0, max: 0, current: 0 },
    { min: -22222, max: 0, current: 0 },
  ]) {
    expect(parseClocks(JSON.stringify({ ...data, graphics }))).toBeNull();
  }
  expect(parseClocks("no card")).toBeNull();
  expect(parseClocks(JSON.stringify({ ...data, id: "--help" }))).toBeNull();
  expect(clockArguments("card1", data, "graphics", -5)).toEqual([
    "/usr/bin/pkexec",
    "--disable-internal-agent",
    "/usr/libexec/dashi/dashi-gpu-clocks",
    "try",
    "card1",
    data.id,
    "graphics",
    "0",
    "-5",
  ]);
  for (const n of [0, 1.1, 101, -101, Number.NaN]) expect(() => clockArguments("card1", data, "graphics", n)).toThrow();
  expect(() => clockArguments("card1", data, "memory", 5)).toThrow();
  expect(() => clockArguments("../../card1", data, "graphics", 5)).toThrow();
});

test("a fragmented helper reply can start one trial but cannot claim success early", async () => {
  const chunks = (...parts: string[]) =>
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (const text of parts) controller.enqueue(new TextEncoder().encode(text));
        controller.close();
      },
    });
  let count = 0;
  const ready = () => count++;
  expect(await clockReply(chunks("tr", "ial", "\n", "ke", "pt\n"), ready)).toBe("kept");
  expect(count).toBe(1);
  expect(await clockReply(chunks("trial\nrestored\n"), ready)).toBe("restored");
  expect(count).toBe(2);
  for (const text of ["kept\n", "trial", "x".repeat(35), "error\nkept\n"]) expect(await clockReply(chunks(text), ready)).toBeNull();
  expect(count).toBe(2);
  expect(await clockReply(chunks("trial\n"), ready)).toBeNull();
});

async function board() {
  const listeners: ((event: NativeEvent) => void)[] = [];
  const output: NativeTransport = { send() {}, onEvent: (listener) => listeners.push(listener), onClose() {}, simulate() {}, close() {} };
  const calls: unknown[] = [];
  let started: () => void = () => {};
  const tool: typeof clockTool = {
    async inspect(card) {
      calls.push(["inspect", card]);
      return data;
    },
    start(card, report, domain, target, ready) {
      calls.push(["try", card, report.id, domain, target]);
      started = ready;
      const result = Promise.withResolvers<"kept" | "restored">();
      return {
        result: result.promise,
        answer: (keep) => {
          calls.push(["decision", keep]);
          result.resolve(keep ? "kept" : "restored");
        },
      };
    },
  };
  const root = render(
    <View>
      <ClockPanel card="card0" tool={tool} />
    </View>,
    output,
  );
  await settle();
  const press = async (id: string) => {
    const nodeId = root.nodeId(id);
    if (!nodeId) throw new Error(`Missing control ${id}`);
    for (const listener of listeners) listener({ type: "press", nodeId });
    await settle();
  };
  return {
    root,
    press,
    calls,
    ready: async () => {
      started();
      await settle();
    },
  };
}

test("opening the panel has no driver calls and reviewing a proposed change does not run the helper", async () => {
  const { root, press, calls, ready } = await board();
  expect(calls).toEqual([]);
  await press("clock-inspect");
  expect(root.nodeId("offset:graphics")).toBeTruthy();
  expect(root.nodeId("offset:memory")).toBeFalsy();
  await press("offset-lower:graphics");
  await press("offset-review:graphics");
  await press("clock-cancel");
  expect(calls).toEqual([["inspect", "card0"]]);
  await press("offset-lower:graphics");
  await press("offset-review:graphics");
  await press("clock-test");
  expect(calls.at(-1)).toEqual(["try", "card0", data.id, "graphics", -5]);
  expect(root.nodeId("clock-keep")).toBeFalsy();
  await ready();
  await press("clock-keep");
  expect(calls.at(-1)).toEqual(["decision", true]);
  expect(root.nodeId("clock-result")).toBeTruthy();
  root.unmount();
  await settle();
  expect(calls).toHaveLength(3);
});

test("closing Graphics while authorizing or testing cancels the pending trial", async () => {
  for (const running of [false, true]) {
    const { root, press, calls, ready } = await board();
    await press("clock-inspect");
    await press("offset-raise:graphics");
    await press("offset-review:graphics");
    await press("clock-test");
    if (running) await ready();
    root.unmount();
    await settle();
    expect(calls.at(-1)).toEqual(["decision", false]);
    expect(calls).toHaveLength(3);
  }
});
