/** A PIN's digits, by a remote's keys, a keyboard's and a pointer's (docs/signin.md). */
import { expect, test } from "bun:test";
import type { WindowKeyInfo } from "@mirinjs/metal";
import { isPin, PIN_LENGTH, PinPad } from "../src/index.ts";
import { type PinState, stepPin } from "../src/pin-pad.tsx";
import { fakeClockEachTest } from "./support/time.ts";
import { sent } from "./support/tree.ts";

fakeClockEachTest();

const keyed = (key: Partial<WindowKeyInfo> & { key: string }): WindowKeyInfo => ({ ctrl: false, alt: false, shift: false, meta: false, repeat: false, ...key });

const EMPTY: PinState = { value: "", ring: null };
/** Presses keys by name; a digit is typed. */
function press(names: string, from: PinState = EMPTY): PinState & { act?: string } {
  return names
    .split(" ")
    .reduce<PinState & { act?: string }>((state, name) => stepPin(state, keyed(/^\d$/.test(name) ? { key: name, text: name } : { key: name })), from);
}

test("A remote types a PIN with four directions and Center, and answers with OK", () => {
  // The first direction shows the ring on 5; 2 is above it, 4 to its left.
  const typed = press("right up enter down left enter");
  expect(typed).toMatchObject({ value: "24", ring: 3 });
  expect(press("down down right right enter", typed)).toMatchObject({ value: "24", act: "done" });
  expect(press("down down enter", typed)).toMatchObject({ value: "2" });
});

test("The ring stops at the edges, and Center with nothing typed only shows it", () => {
  expect(press("enter")).toEqual({ value: "", ring: 4 });
  expect(press("up up up up left left left")).toMatchObject({ ring: 0 });
  expect(press("down down down down right right")).toMatchObject({ ring: 11 });
});

test("A keyboard types digits only, Return answers, Esc cancels, and no more than twelve fit", () => {
  expect(press("1 2 3 4 enter")).toMatchObject({ value: "1234", act: "done" });
  expect(press("1 2 backspace 5 escape")).toMatchObject({ value: "15", act: "cancel" });
  const pasted = keyed({ key: "v", pasted: "12 34-56 78 90 12 34" });
  expect(stepPin(EMPTY, pasted).value).toHaveLength(PIN_LENGTH.longest);
  expect(press("x")).toEqual(EMPTY);
});

test("A held Center types one digit", () => {
  const held = stepPin({ value: "", ring: 0 }, keyed({ key: "enter", repeat: true }));
  expect(held.value).toBe("");
});

test("Four to twelve digits are a PIN", () => {
  expect(["1234", "123456789012"].every(isPin)).toBe(true);
  expect(["123", "1234567890123", "12a4", ""].some(isPin)).toBe(false);
});

test("The digits typed are dots, never drawn or read out", async () => {
  const { node, root } = await sent(<PinPad value="907" onChangeValue={() => {}} onSubmit={() => {}} onCancel={() => {}} />);
  const dots = JSON.stringify(node("pin:dots"));
  expect(dots).toContain("3 digits");
  expect(dots).not.toContain("907");
  root.unmount();
});
