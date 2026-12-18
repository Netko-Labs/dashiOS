/** The remote's Power (docs/tv/design.md, "The remote"): the screen goes off at once, and the next input brings it back. */

import { expect, test } from "bun:test";
import type { CompositorEvent } from "../src/compositor/index.ts";
import { type IdleHost, IdlePolicy } from "../src/idle.ts";
import { fakeClockEachTest, settle } from "./support/time.ts";

const clock = fakeClockEachTest();

function idle() {
  const power: boolean[] = [];
  const asked: number[][] = [];
  let hear: (event: CompositorEvent) => void = () => {};
  const policy = new IdlePolicy({
    power: async ({ on }: { on: boolean }) => void power.push(on),
    idle: async ({ timeouts }: { timeouts: number[] }) => void asked.push(timeouts),
    on: (listener: typeof hear) => {
      hear = listener;
      return () => {};
    },
  } as unknown as IdleHost);
  return { policy, power, asked, input: () => hear({ event: "active" } as CompositorEvent) };
}

test("it turns the screens off and asks to hear of the next input, which lights them", async () => {
  const { policy, power, asked, input } = idle();
  await policy.darken();
  expect([power, asked]).toEqual([[false], [[1]]]);
  input();
  await settle();
  expect(power).toEqual([false, true]);
});

test("the press that lights them doesn't turn them off again; a later one does", async () => {
  const { policy, power, input } = idle();
  await policy.darken();
  input();
  await policy.darken();
  expect(power).toEqual([false, true]);
  await clock.advance(1_000);
  await policy.darken();
  expect(power).toEqual([false, true, false]);
});

test("on a TV the screens go dark asking that a press only wakes them, and are lit without it", async () => {
  const sent: unknown[] = [];
  let hear: (event: CompositorEvent) => void = () => {};
  const policy = new IdlePolicy({
    power: async (params: unknown) => void sent.push(params),
    idle: async () => {},
    on: (listener: typeof hear) => {
      hear = listener;
      return () => {};
    },
  } as unknown as IdleHost);
  policy.wakeOnly = true;
  await policy.darken();
  hear({ event: "active" } as CompositorEvent);
  await settle();
  expect(sent).toEqual([{ on: false, swallow: true }, { on: true }]);
});

test("a starting shell lights the screens without asking whether they are dark, and a refusal is only logged", async () => {
  const { policy, power } = idle();
  await policy.lightAtStart();
  expect(power).toEqual([true]);
  const failing = new IdlePolicy({
    power: async () => Promise.reject(new Error("no screens")),
    idle: async () => {},
    on: () => () => {},
  } as unknown as IdleHost);
  const logged = console.error;
  console.error = () => {};
  try {
    await failing.lightAtStart();
  } finally {
    console.error = logged;
  }
});
