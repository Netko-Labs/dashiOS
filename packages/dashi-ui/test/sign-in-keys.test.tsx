/** Signing in with a remote (D1700): the ring among the keys on screen, what they type, and the login screen worked with them alone. */

import { expect, test } from "bun:test";
import { render } from "@mirinjs/metal";
import { useState } from "react";
import { LoginScreen } from "../src/sign-in/index.ts";
import { chooseKey, KEYS_START, type KeysDirection, type KeysState, keyRows, moveKeys, onSubmit } from "../src/sign-in/lib/keys-grid.ts";
import { fakeHost, layOut } from "./host.ts";
import { windowKey } from "./support/controls-view.ts";
import { settle } from "./support/time.ts";

const go = (state: KeysState, steps: KeysDirection[], people = 1): KeysState => steps.reduce((at, step) => moveKeys(at, step, people, 0), state);
const place = (state: KeysState) => [state.person, state.row, state.column];

test("every printable ASCII character can be chosen", () => {
  const pages: KeysState[] = [KEYS_START, { ...KEYS_START, shift: true }, { ...KEYS_START, page: "marks" }];
  const reach = new Set([" ", ...pages.flatMap((page) => keyRows(page).flat())]);
  const missing = Array.from({ length: 95 }, (_, index) => String.fromCharCode(32 + index)).filter((char) => !reach.has(char));
  expect(missing).toEqual([]);
  for (const page of pages) expect(keyRows(page).map((row) => row.length)).toEqual([10, 10, 10, 10]);
});

test("a direction stops at the edge, and going down and up again keeps the column", () => {
  expect(place(go(KEYS_START, ["left"]))).toEqual([null, 1, 0]);
  expect(place(go(KEYS_START, ["up", "up", "up"]))).toEqual([null, 0, 0]);
  const wide = go(KEYS_START, ["right", "right", "right", "down", "down", "down", "down"]);
  expect(place(wide)).toEqual([null, 4, 3]);
  expect(place(go(wide, ["up"]))).toEqual([null, 3, 3]);
  // The wide keys are two columns each.
  expect(place(go(wide, ["right"]))).toEqual([null, 4, 4]);
  expect(place(go(onSubmit(KEYS_START), ["right"]))).toEqual([null, 4, 8]);
});

test("left of the keys are the people, when there are more than one", () => {
  expect(go(KEYS_START, ["left"], 3).person).toBe(0);
  expect(go(KEYS_START, ["left", "down", "down", "down"], 3).person).toBe(2);
  expect(go(KEYS_START, ["left", "right"], 3).person).toBeNull();
  expect(chooseKey({ ...KEYS_START, person: 2 }).edit).toEqual({ kind: "person", index: 2 });
});

test("shift is for one letter", () => {
  const shifted = chooseKey({ ...KEYS_START, row: 4, column: 1 }).state;
  expect(shifted.shift).toBe(true);
  const letter = chooseKey({ ...shifted, row: 1, column: 1 });
  expect([letter.edit, letter.state.shift]).toEqual([{ kind: "type", text: "B" }, false]);
  expect(chooseKey({ ...shifted, row: 0, column: 0 }).state.shift).toBe(true);
});

function remote(people: { key: string; name: string }[] = []) {
  const host = fakeHost();
  const seen = { value: "", submitted: [] as string[], chosen: [] as string[] };
  function Login() {
    const [value, setValue] = useState("");
    seen.value = value;
    return (
      <LoginScreen
        day=""
        time="9:41"
        display={false}
        name="Alex Kim"
        value={value}
        onChangeText={setValue}
        onSubmit={() => seen.submitted.push(seen.value)}
        hint=""
        people={people}
        chosen={people[0]?.key ?? null}
        onChoose={(key) => seen.chosen.push(key)}
        keys
      />
    );
  }
  const root = render(<Login />, host.transport);
  const press = async (...keys: string[]): Promise<void> => {
    for (const key of keys) host.emit(windowKey(root.nodeId("login-screen") ?? "", key));
    await settle();
  };
  const start = async (): Promise<void> => {
    await settle();
    layOut(host, root.nodeId("login-screen"), 960, 540);
    await settle();
  };
  return { host, root, seen, press, start };
}

test("directions, the button and Back are enough to sign in", async () => {
  const { host, root, seen, press, start } = remote();
  await start();
  // The field leaves the keyboard to the keys.
  expect(host.last()).not.toContain('"autoFocus":true');
  // The screen is the desktop's until the remote is used; the press that brings the keys does nothing else.
  expect(root.nodeId("login-keys")).toBeUndefined();
  await press("enter");
  expect([seen.value, root.nodeId("login-keys") !== undefined]).toEqual(["", true]);
  await press("enter", "right", "enter", "enter");
  expect(seen.value).toBe("abb");
  await press("escape");
  expect(seen.value).toBe("ab");
  await press("down", "down", "down", "right", "right", "right", "right", "enter");
  expect(seen.submitted).toEqual(["ab"]);
  await press("escape", "escape", "escape");
  expect([seen.value, root.nodeId("login-keys")]).toEqual(["", undefined]);
  root.unmount();
});

test("a real keyboard types too, and its Return signs in", async () => {
  const { host, root, seen, press, start } = remote();
  await start();
  const type = (text: string) => host.emit({ ...windowKey(root.nodeId("login-screen") ?? "", text), text } as Parameters<typeof host.emit>[0]);
  for (const char of "a b") type(char);
  await settle();
  expect(seen.value).toBe("a b");
  await press("backspace", "enter");
  expect(seen.submitted).toEqual(["a "]);
  root.unmount();
});

test("someone else is chosen with the remote", async () => {
  const { root, seen, press, start } = remote([
    { key: "alexk", name: "Alex Kim" },
    { key: "sam", name: "Sam Park" },
  ]);
  await start();
  await press("left", "left", "down", "enter");
  expect(seen.chosen).toEqual(["sam"]);
  expect(seen.submitted).toEqual([]);
  root.unmount();
});
