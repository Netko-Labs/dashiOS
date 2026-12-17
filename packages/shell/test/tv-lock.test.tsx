/** The TV's lock and its prompts (D1712): what unlocks, what they say, and that a remote's keys are enough. */

import { afterEach, expect, test } from "bun:test";
import type { Home } from "@dashi/home";
import { type NativeEvent, type NativeHostOptions, type NativeRoot, render } from "@mirinjs/metal";
import type { ReactElement } from "react";
import type { LockFace } from "../src/lock/index.ts";
import { SheetStore } from "../src/polkit/index.ts";
import type { PinState } from "../src/shared/accounts/index.ts";
import { ANY_SCREEN } from "../src/television/lib/covering.ts";
import { lockHint, TvLock, tvLock } from "../src/television/lib/lock.tsx";
import { chooseTvPin, TvPolkit } from "../src/television/lib/prompts.tsx";
import { fakeHost } from "./support/editor-view.ts";
import { key } from "./support/lock.tsx";
import { fakeClockEachTest, settle } from "./support/time.ts";

fakeClockEachTest();
const NO_TILES = { online: true, tiles: [] };
const HOUSE: Home = { subscribe: () => () => {}, get: () => NO_TILES, act: () => {}, stop: () => {} };
const PLACE = { screen: ANY_SCREEN, print: null };
const ACCESS = { textSize: 1, increaseContrast: false, reduceTransparency: false, reduceMotion: false };

let root: NativeRoot | null = null;
afterEach(() => root?.unmount());

/** `element` on a fake host, and a remote's presses on the node `testID`. */
function shown(element: ReactElement, testID: string) {
  const host = fakeHost();
  const here = render(element, host.transport);
  root = here;
  const press = async (...names: string[]): Promise<void> => {
    await settle();
    for (const name of names) host.emit(key(here.nodeId(testID) ?? "", name));
    await settle();
  };
  return { host, root: here, press };
}

/** dashi-signin with the PIN 2468 and the password "correct horse", and how it stands. */
function accounts(pin: PinState) {
  const state = { pin, asked: [] as string[] };
  const signIn = {
    unlocks: async (answer: string) => {
      state.asked.push(answer);
      if (answer === "correct horse") state.pin = "set";
      return answer === "correct horse" || (state.pin === "set" && answer === "2468");
    },
  };
  return { state, needs: { home: HOUSE, signIn, pin: () => state.pin } };
}
const isPassword = async (answer: string): Promise<boolean> => answer === "correct horse";

test("the PIN unlocks, and so does the password, without the tool being asked about it", async () => {
  const { state, needs } = accounts("set");
  const { check } = tvLock(needs);
  expect([await check("2468", isPassword), await check("1111", isPassword), await check("correct horse", isPassword)]).toEqual([true, false, true]);
  expect(state.asked).toEqual(["2468", "1111"]);
});

test("a PIN that is off doesn't unlock, and the password turns it on again", async () => {
  const { state, needs } = accounts("off");
  const { check } = tvLock(needs);
  expect([await check("2468", isPassword), state.asked]).toEqual([false, []]);
  expect(await check("correct horse", isPassword)).toBe(true);
  expect(state.pin).toBe("set");
});

test("with no PIN nothing is asked of the tool, and a tool that fails is a no", async () => {
  const { state, needs } = accounts("none");
  expect([await tvLock(needs).check("2468", isPassword), state.asked]).toEqual([false, []]);
  const broken = { ...accounts("set").needs, signIn: { unlocks: () => Promise.reject(new Error("no pkexec")) } };
  expect(await tvLock(broken).check("2468", isPassword)).toBe(false);
});

test("the line says which of the two is wanted, and why the PIN is gone", () => {
  expect([lockHint("asking", "pin", "set"), lockHint("wrong", "password", "none")]).toEqual(["Enter your PIN", "Wrong password. Try again."]);
  expect(lockHint("wrong", "password", "off")).toContain("Use your password");
});

test("a remote unlocks with the PIN; a screen without the keys is only covered", async () => {
  const tried: string[] = [];
  const face: LockFace = {
    main: true,
    name: "Alex Kim",
    access: { subscribe: () => () => {}, get: () => ACCESS },
    onAccess: () => {},
    onPower: () => {},
    onSubmit: async (answer) => (tried.push(answer) > 1 ? "right" : "wrong"),
    waitMs: () => 0,
  };
  const { host, root: lock, press } = shown(<TvLock face={face} {...accounts("set").needs} />, "tv-login");
  await settle();
  host.emit({ type: "resize", nodeId: lock.nodeId("tv-lock") ?? "", bounds: { x: 0, y: 0, width: 1280, height: 720 } } as NativeEvent);
  await press("enter", "enter", "enter", "enter", "enter", "enter", "down", "down", "right", "enter");
  expect(tried).toEqual(["5555"]);
  expect(host.trees.at(-1)).toContain("Wrong PIN. Try again.");
  lock.unmount();
  const other = shown(<TvLock face={{ ...face, main: false }} {...accounts("set").needs} />, "tv-lock");
  await settle();
  other.host.emit({ type: "resize", nodeId: other.root.nodeId("tv-lock") ?? "", bounds: { x: 0, y: 0, width: 1280, height: 720 } } as NativeEvent);
  await settle();
  expect(other.root.nodeId("tv-login")).toBeUndefined();
});

test("an administrator's prompt takes the PIN, and once it is off the password", async () => {
  const answers: string[] = [];
  const store = new SheetStore({
    message: "Authentication is needed to install software",
    icon: null,
    users: [{ uid: 1000, login: "alexk", label: "Alex Kim" }],
    user: 1000,
    phase: "prompt",
    prompt: "Password",
    pin: true,
    echo: false,
    details: [],
    detailsOpen: false,
    notice: null,
  });
  const actions = {
    submit: (answer: string) => void answers.push(answer),
    cancel: () => void answers.push("cancelled"),
    pick: () => {},
    toggleDetails: () => {},
  };
  const { host, root: prompt, press } = shown(<TvPolkit store={store} actions={actions} {...PLACE} />, "tv-prompt");
  await press("enter", "enter", "enter", "enter", "down", "down", "right", "enter");
  expect(answers).toEqual(["5555"]);
  expect(host.trees.at(-1)).toContain("Enter your PIN to allow this.");
  store.set({ pin: false, notice: { kind: "error", text: "Too many wrong PINs." } });
  await settle();
  expect([prompt.nodeId("tv-pin-5"), host.trees.at(-1)?.includes("Too many wrong PINs.")]).toEqual([undefined, true]);
  await press("escape");
  expect(answers).toEqual(["5555", "cancelled"]);
});

test("choosing a PIN asks for it twice, and the screen is gone before it is set", () => {
  const said: string[] = [];
  let drawn: ReactElement | null = null;
  const open = (_options: NativeHostOptions, element: ReactElement) => {
    drawn = element;
    return { close: () => void said.push("closed") };
  };
  chooseTvPin(open as unknown as Parameters<typeof chooseTvPin>[0], PLACE, (pin) => void said.push(pin));
  const props = (drawn as unknown as ReactElement<{ onChosen: (pin: string) => void }>).props;
  props.onChosen("5555");
  expect(said).toEqual(["closed", "5555"]);
});

test("the same PIN twice is chosen; two different ones start over", async () => {
  const chosen: string[] = [];
  let element: ReactElement | null = null;
  const open = (_options: NativeHostOptions, drawn: ReactElement) => {
    element = drawn;
    return { close: () => {} };
  };
  chooseTvPin(open as unknown as Parameters<typeof chooseTvPin>[0], PLACE, (pin) => void chosen.push(pin));
  const { host, press } = shown(element as unknown as ReactElement, "tv-prompt");
  const four = ["enter", "enter", "enter", "enter"];
  await press(...four, "down", "down", "right", "enter");
  expect(host.trees.at(-1)).toContain("Once more");
  await press("left", ...four, "right", "enter");
  expect([chosen, host.trees.at(-1)?.includes("don't match")]).toEqual([[], true]);
  await press("left", ...four, "right", "enter");
  await press("left", ...four, "right", "enter");
  expect(chosen).toEqual(["0000"]);
});
