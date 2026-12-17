/**
 * The TV's login screen worked with a remote's keys alone (D1702, D1712): waking it, choosing who, the home, power, the PIN
 * and the password.
 */

import { beforeEach, expect, test } from "bun:test";
import { render } from "@mirinjs/metal";
import { useState } from "react";
import type { AccessChoices } from "../src/index.ts";
import { TvLogin, type TvPerson, type TvPhase, type TvTile } from "../src/tv/index.ts";
import { IDLE_MS } from "../src/tv/lib/control.ts";
import { fakeHost } from "./host.ts";
import { windowKey } from "./support/controls-view.ts";
import { fakeClockEachTest, settle } from "./support/time.ts";

const clock = fakeClockEachTest();

const PEOPLE = [
  { key: "alexk", name: "Alex Kim" },
  { key: "sam", name: "Sam Park" },
];
const TILES: TvTile[] = [
  { id: "0", kind: "light", name: "Sofa lamp", words: "On", on: true, acts: true },
  { id: "1", kind: "lock", name: "Front door", words: "Locked", on: false, acts: false },
];

let seen: { value: string; submitted: string[]; chosen: string[]; acted: string[]; power: string[]; access: Partial<AccessChoices>[] };
beforeEach(() => {
  seen = { value: "", submitted: [], chosen: [], acted: [], power: [], access: [] };
});

function remote(tiles: readonly TvTile[] = [], people: readonly TvPerson[] = PEOPLE) {
  const host = fakeHost();
  let setPhase: (phase: TvPhase) => void = () => {};
  function Login() {
    const [value, setValue] = useState("");
    const [phase, put] = useState<TvPhase>("asking");
    const [who, setWho] = useState("alexk");
    seen.value = value;
    setPhase = put;
    return (
      <TvLogin
        day="Thursday, December 17"
        time="9:41"
        display={false}
        people={people}
        chosen={who}
        onChoose={(key) => {
          seen.chosen.push(key);
          setWho(key);
        }}
        value={value}
        onChangeText={setValue}
        onSubmit={() => seen.submitted.push(seen.value)}
        placeholder="Password"
        secure
        submit="Sign In"
        hint={(by) => `by ${by}`}
        phase={phase}
        home={{ tiles, onAct: (id) => seen.acted.push(id) }}
        onPower={(what) => seen.power.push(what)}
        access={{
          choices: { textSize: 1.15, increaseContrast: false, reduceTransparency: false, reduceMotion: false },
          onChange: (change) => seen.access.push(change),
          switches: ["increaseContrast"],
        }}
      />
    );
  }
  const root = render(<Login />, host.transport);
  const send = (key: string, more: object = {}): void =>
    host.emit({ ...windowKey(root.nodeId("tv-login") ?? "", key), ...more } as Parameters<typeof host.emit>[0]);
  const press = async (...keys: string[]): Promise<void> => {
    await settle();
    for (const key of keys) send(key);
    await settle();
  };
  const shows = (testID: string): boolean => root.nodeId(testID) !== undefined;
  return { host, root, send, press, shows, phase: (next: TvPhase) => setPhase(next) };
}

test("directions, Center and Back are enough to sign in", async () => {
  const { root, press, shows } = remote();
  await settle();
  expect(shows("tv-rest")).toBe(true);
  await press("enter");
  expect(shows("tv-people-scene")).toBe(true);
  expect(seen.chosen).toEqual([]);
  await press("right", "enter");
  expect([seen.chosen, shows("tv-entry")]).toEqual([["sam"], true]);
  await press("enter", "right", "enter", "enter");
  expect(seen.value).toBe("abb");
  await press("escape");
  expect(seen.value).toBe("ab");
  await press("down", "down", "down", "right", "right", "right", "right", "enter");
  expect(seen.submitted).toEqual(["ab"]);
  root.unmount();
});

test("a real keyboard types from rest, Space included, and its Return signs in", async () => {
  const { root, press, send, shows } = remote();
  await settle();
  for (const text of "a b") send(text, { text });
  await settle();
  expect([seen.value, shows("tv-entry")]).toEqual(["a b", true]);
  await press("backspace", "enter");
  expect(seen.submitted).toEqual(["a "]);
  root.unmount();
});

test("the light is worked before anyone signs in; the lock only tells", async () => {
  const { root, press, shows } = remote(TILES);
  await settle();
  expect([shows("tv-tile-0"), shows("tv-tile-1")]).toEqual([true, true]);
  await press("enter", "down", "enter", "right", "enter");
  expect(seen.acted).toEqual(["0", "0"]);
  root.unmount();
});

test("Shut Down waits for a second press, and forgets the first", async () => {
  const { root, press } = remote();
  const shutDown = ["down", "right", "right", "right", "enter"];
  await press("enter", ...shutDown);
  expect(seen.power).toEqual([]);
  clock.advance(3000);
  await press("enter");
  expect(seen.power).toEqual([]);
  await press("enter");
  expect(seen.power).toEqual(["shutdown"]);
  root.unmount();
});

test("text size and contrast are a remote's too", async () => {
  const { root, press } = remote();
  await press("enter", "down", "left", "left", "enter", "right", "enter");
  expect(seen.access).toEqual([{ textSize: 1.3 }, { increaseContrast: true }]);
  root.unmount();
});

test("left alone it goes back to rest and forgets what was typed, but not while it checks", async () => {
  const { root, press, shows, phase } = remote();
  await press("enter", "enter", "enter");
  expect(seen.value).toBe("a");
  phase("busy");
  await settle();
  clock.advance(IDLE_MS);
  await settle();
  expect(shows("tv-entry")).toBe(true);
  phase("asking");
  await settle();
  clock.advance(IDLE_MS);
  await settle();
  expect([seen.value, shows("tv-rest")]).toEqual(["", true]);
  root.unmount();
});

test("after a wrong password the ring is at the first letter, and the field says how many, not what", async () => {
  const { host, root, press, phase } = remote();
  await press("enter", "enter", "right", "enter");
  expect(host.last()).toContain("Password, 1 typed");
  await press("down", "down", "down", "right", "right", "right", "right", "enter");
  phase("busy");
  await settle();
  phase("wrong");
  await press("enter");
  expect(seen.value).toBe("ba");
  root.unmount();
});

test("with a PIN its keys come first: five buttons of a remote sign in, and held Back clears", async () => {
  const { host, root, press, send, shows } = remote([], [{ key: "alexk", name: "Alex Kim", pin: true }]);
  await press("enter", "enter");
  expect([shows("tv-pin-5"), shows("tv-entry")]).toEqual([true, true]);
  await press("enter", "left", "enter", "up", "enter", "right", "enter");
  expect(seen.value).toBe("5412");
  send("escape", { repeat: true });
  await settle();
  expect([seen.value, shows("tv-pin-5")]).toEqual(["", true]);
  await press("enter", "enter", "enter", "down", "down", "down", "right", "enter");
  // Three digits are no PIN: the last key waits for a fourth.
  expect([seen.value, seen.submitted]).toEqual(["222", []]);
  expect(host.last()).toContain('"disabled":true');
  await press("left", "enter", "right", "enter");
  expect(host.last()).not.toContain('"disabled":true');
  expect(seen.submitted).toEqual(["2220"]);
  root.unmount();
});

test("Use password is under the PIN's keys, and Back comes back to them", async () => {
  const { host, root, press, shows } = remote([], [{ key: "alexk", name: "Alex Kim", pin: true }]);
  await press("enter", "enter", "enter", "down", "down", "down", "enter");
  expect([seen.value, shows("tv-pin-5")]).toEqual(["", false]);
  expect(host.last()).toContain("by password");
  await press("enter", "escape", "escape");
  expect([seen.value, shows("tv-pin-5")]).toEqual(["", true]);
  await press("escape");
  expect(shows("tv-people-scene")).toBe(true);
  root.unmount();
});
