/**
 * The Mochi lock on a screen (LK-1 to LK-5, LK-10): at rest the date, the glass clock, the weather, the cards and
 * you, and nothing else; a key reaches and types, the sign-in comes in 300 ms, Esc goes back; a press on a card
 * asks for the password and says what it opens; untouched it rests into Glance. Words are the mode's.
 */

import { afterEach, expect, test } from "bun:test";
import { loginColors } from "@dashi/ui";
import type { NativeEvent } from "@mirinjs/metal";
import { GLANCE_AFTER_MS } from "../src/lock/lib/rest.ts";
import { lockTime } from "../src/widgets/index.ts";
import { key, type LockRun, renderLock } from "./support/lock.tsx";
import { fakeClockEachTest, settle } from "./support/time.ts";

const clock = fakeClockEachTest(new Date(2026, 11, 1, 9, 41));
let run: LockRun | null = null;
afterEach(() => {
  run?.unmount();
  run = null;
});

/** Advance the frames of a motion (16 ms each) and let React draw. */
async function frames(ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 16) {
    clock.advance(16);
    await settle();
  }
}

test("at rest: the glass clock, the battery's card and you; no field, no status, no power", async () => {
  run = await renderLock();
  for (const id of ["lock-clock", "lock-card-battery", "lock-face"]) expect(run.root.nodeId(id)).toBeDefined();
  for (const id of ["login-field", "lock-status", "login-power"]) expect(run.root.nodeId(id)).toBeUndefined();
  expect(run.last()).toContain("Type your password");
  expect(run.last()).toContain("86%");
  // Nothing over the wallpaper at rest: the sheet is clear (LK-1).
  expect(run.last()).toContain('"background":"#00000000"');
});

test("a key reaches and types it; in 300 ms the field, the status and power are there; Esc goes back", async () => {
  run = await renderLock();
  await run.emit(key(run.node("lock-screen"), "a", "a"));
  await frames(320);
  expect(run.root.nodeId("login-field")).toBeDefined();
  expect(run.root.nodeId("lock-status")).toBeDefined();
  expect(run.root.nodeId("login-power")).toBeDefined();
  expect(run.last()).toContain('"value":"a"');
  expect(run.scene.getSnapshot().phase).toBe("reach");
  await run.emit(key(run.node("lock-screen"), "escape"));
  await frames(260);
  expect(run.scene.getSnapshot().phase).toBe("rest");
  expect(run.root.nodeId("login-field")).toBeUndefined();
});

test("10 s with nothing typed goes back to rest, and the field forgets", async () => {
  run = await renderLock();
  await run.emit(key(run.node("lock-screen"), "x", "x"));
  await frames(320);
  clock.advance(10_000);
  await frames(260);
  expect(run.scene.getSnapshot().phase).toBe("rest");
  expect(run.last()).not.toContain('"value":"x"');
});

test("a press on a card asks for the password and says what it will open", async () => {
  run = await renderLock();
  await run.emit({ type: "press", nodeId: run.node("lock-card-battery") } as NativeEvent);
  await frames(320);
  expect(run.last()).toContain("Unlock to open Battery");
});

test("untouched, the lock rests into Glance, on true black; a press wakes it", async () => {
  run = await renderLock();
  expect(run.root.nodeId("glance")).toBeUndefined();
  clock.advance(GLANCE_AFTER_MS + 1000);
  await settle();
  const glance = run.root.nodeId("glance");
  expect(glance).toBeDefined();
  expect(run.last()).toContain(`"id":"${glance}"`);
  await run.emit({ type: "press", nodeId: glance ?? "" } as NativeEvent);
  expect(run.root.nodeId("glance")).toBeUndefined();
});

for (const mode of ["light", "dark"] as const) {
  test(`in ${mode} the lock's words are ${mode === "light" ? "the text colour" : "white"}, and reaching lays the sheet's wash where no glass is drawn`, async () => {
    run = await renderLock({ dark: mode === "dark" });
    expect(run.last()).toContain(loginColors(mode).ink);
    await run.emit(key(run.node("lock-screen"), "enter"));
    await frames(320);
    expect(run.last().toLowerCase()).toContain(loginColors(mode).ground.toLowerCase());
  });
}

test("the lock backs its words with glass over personal photos and Yuzu prints", async () => {
  run = await renderLock({ look: { photo: true } });
  expect(run.root.nodeId("lock-breath-date")).toBeDefined();
  // Your name and the line share one breath.
  expect(run.root.nodeId("lock-breath-you")).toBeDefined();
  run.unmount();
  run = await renderLock();
  expect(run.root.nodeId("lock-breath-date")).toBeDefined();
  expect(run.root.nodeId("lock-breath-you")).toBeDefined();
});

test("the lock's time pads its hours in 24-hour time", () => {
  const nine = new Date(2026, 10, 15, 9, 5).getTime();
  expect(lockTime(nine, true)).toBe("09:05");
  expect(lockTime(nine, false)).toBe("9:05");
});

test("on a TV a remote unlocks: a press brings the keys up, they type, and Back goes to rest", async () => {
  const tried: string[] = [];
  run = await renderLock({ keys: true, submit: async (password) => (tried.push(password) ? "wrong" : "right") });
  const press = async (...names: string[]): Promise<void> => {
    for (const name of names) await run?.emit(key(run.node("lock-screen"), name));
  };
  await press("down");
  await frames(320);
  expect(run.root.nodeId("login-keys")).toBeDefined();
  await press("enter", "right", "enter", "down", "down", "down", "right", "right", "right", "right", "right", "right", "right", "enter");
  expect(tried).toEqual(["ab"]);
  await frames(600);
  await press("escape", "escape", "escape", "escape");
  await frames(320);
  expect([run.root.nodeId("login-keys"), run.scene.getSnapshot().phase]).toEqual([undefined, "rest"]);
});
