/** The administrator's prompt on a TV (docs/signin.md, "With a remote"): the password is typed on keys on the screen. */

import { expect, test } from "bun:test";
import { type NativeEvent, type NativeTransport, render } from "@mirinjs/metal";
import { SheetStore } from "../src/polkit/lib/model.ts";
import { PolkitPrompt } from "../src/polkit/lib/prompt.tsx";
import { PolkitSheet } from "../src/polkit/lib/sheet.tsx";
import { key } from "./support/lock.tsx";
import { fakeClockEachTest, settle } from "./support/time.ts";

fakeClockEachTest();

const store = (pin: boolean) =>
  new SheetStore({
    message: "Change it",
    icon: null,
    users: [{ uid: 1000, login: "ada", label: "Ada" }],
    user: 1000,
    phase: "prompt",
    prompt: "Password",
    pin,
    echo: false,
    details: [],
    detailsOpen: false,
    notice: null,
  });

function sheet(pin = false) {
  const said: string[] = [];
  const listeners: ((event: NativeEvent) => void)[] = [];
  const transport: NativeTransport = { send() {}, onEvent: (listener) => listeners.push(listener), onClose() {}, simulate() {}, close() {} };
  const actions = { submit: (text: string) => said.push(`submit ${text}`), cancel: () => said.push("cancel"), pick: () => {}, toggleDetails: () => {} };
  const root = render(<PolkitSheet store={store(pin)} actions={actions} remote={{ height: 720 }} />, transport);
  const press = async (...names: string[]): Promise<void> => {
    for (const name of names) for (const listener of listeners) listener(key(root.nodeId("polkit-remote") ?? "", name));
    await settle();
  };
  return { root, said, press };
}

test("the first press already types, and the last key answers", async () => {
  const { root, said, press } = sheet();
  await settle();
  expect(root.nodeId("login-keys")).toBeDefined();
  await press("enter", "right", "enter", "down", "down", "down", "right", "right", "right", "right", "right", "right", "right", "enter");
  expect(said).toEqual(["submit ab"]);
  root.unmount();
});

test("Back takes a letter away, and cancels once there is none", async () => {
  const { root, said, press } = sheet();
  await settle();
  await press("enter", "escape");
  expect(said).toEqual([]);
  await press("escape");
  expect(said).toEqual(["cancel"]);
  root.unmount();
});

test("while a PIN answers its own digits are offered, not the keys", async () => {
  const { root } = sheet(true);
  await settle();
  expect([root.nodeId("polkit-pin") !== undefined, root.nodeId("login-keys")]).toEqual([true, undefined]);
  root.unmount();
});

test("on a TV the prompt covers the screen the home is on; elsewhere it is as big as its sheet", () => {
  const opened: { width?: number; surface?: object }[] = [];
  const open = (options: object) => {
    opened.push(options);
    return { close() {} };
  };
  const actions = { submit() {}, cancel() {}, pick() {}, toggleDetails() {} };
  const show = (remote: ConstructorParameters<typeof PolkitPrompt>[1]): void =>
    new PolkitPrompt(open as unknown as ConstructorParameters<typeof PolkitPrompt>[0], remote).show(store(false), actions);
  show(() => ({ name: "HDMI-A-1", width: 1280, height: 720 }));
  show(null);
  expect(opened[0]).toMatchObject({ width: 1280, height: 720, surface: { output: "HDMI-A-1", exclusiveZone: -1 } });
  expect(opened[1]?.surface).not.toHaveProperty("output");
});
