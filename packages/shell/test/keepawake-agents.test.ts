/**
 * keep_awake, the agents' tool (agents/desktop/keep-awake.ts): its call,
 * and what it does to Keep Awake (the same controller as the bean's, here
 * with logind faked: support/keepawake.ts).
 */

import { expect, test } from "bun:test";
import type { RunContext } from "../src/agents/context.ts";
import { keepAwake } from "../src/agents/desktop/keep-awake.ts";
import { parseCall } from "../src/agents/tools/registry.ts";
import { rig } from "./support/keepawake.ts";
import { fakeClockEachTest } from "./support/time.ts";

fakeClockEachTest();

const said = (result: Awaited<ReturnType<typeof keepAwake>>): string => result.content.map((part) => ("text" in part ? part.text : "")).join("");

function contextFor(controller: ReturnType<typeof rig>["keepAwake"], agentId: number | undefined): RunContext {
  return {
    agent: "Claude Code",
    ...(agentId === undefined ? {} : { agentId }),
    status: () => {},
    desktop: {
      keepAwake: {
        forAgent: (agent: { id: number; name: string }, minutes: number | null) => controller.forAgent(agent, minutes),
        agentOff: (id: number) => controller.agentOff(id),
        snapshot: () => controller.getSnapshot(),
      },
    },
  } as unknown as RunContext;
}

test("its call: on is required, minutes a whole number of a day at most", () => {
  expect(parseCall({ name: "keep_awake", arguments: { on: true } })).toEqual({ name: "keep_awake", on: true });
  expect(parseCall({ name: "keep_awake", arguments: { on: true, minutes: 45 } })).toEqual({ name: "keep_awake", on: true, minutes: 45 });
  expect(parseCall({ name: "keep_awake", arguments: { on: true, minutes: 0 } })).toEqual({ arguments: "`minutes` must be a whole number from 1 to 1440." });
  expect("arguments" in parseCall({ name: "keep_awake", arguments: {} })).toBe(true);
});

test("an agent turns it on for its own work, and off; the person's stays theirs", async () => {
  const { keepAwake: controller, state } = rig();
  state.running = new Set(["agent:4"]);
  const ctx = contextFor(controller, 4);
  expect(said(await keepAwake({ name: "keep_awake", on: true }, ctx))).toContain("until your connection to Dashi ends");
  expect(controller.getSnapshot()).toMatchObject({ on: true, by: { kind: "agent", id: 4, name: "Claude Code" } });
  expect(said(await keepAwake({ name: "keep_awake", on: false }, ctx))).toBe("Keep Awake is off: the computer sleeps as the person set it.");
  controller.turnOn();
  expect(said(await keepAwake({ name: "keep_awake", on: true, minutes: 30 }, ctx))).toBe("Keep Awake was already on, as the person set it; it stays so.");
  expect(said(await keepAwake({ name: "keep_awake", on: false }, ctx))).toContain("only they turn it off");
  expect(controller.getSnapshot().by).toEqual({ kind: "person" });
});

test("at 10 % on battery it can't stay on, and the person's own run has no agent to wait for", async () => {
  const { keepAwake: controller, state } = rig();
  state.battery = { percent: 8, discharging: true };
  const answer = await keepAwake({ name: "keep_awake", on: true, minutes: 20 }, contextFor(controller, 4));
  expect([answer.isError, said(answer)]).toEqual([true, "Keep Awake can't stay on now: the battery is low (10 % or less, not charging)."]);
  expect((await keepAwake({ name: "keep_awake", on: true }, contextFor(controller, undefined))).isError).toBe(true);
});
