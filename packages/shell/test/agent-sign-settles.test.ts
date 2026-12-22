/**
 * An agent's picture of the screen waits for its own sign to settle (D1223): a call changes the sign as it starts
 * (its words, its row in the launcher's Open now when it was quiet, the mark's red dot), and the launcher's list
 * eases to its new height over `MOTION.quick`. A picture taken in that moment showed the list's foot cutting its last
 * row ("All apps" cut in half, or gone), a frame the person never lingers on. The wait is the sign's: a picture taken
 * when nothing of it changed lately is taken at once.
 */

import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MOTION } from "@dashios/ui";
import type { RunContext } from "../src/agents/context.ts";
import { screenHandlers } from "../src/agents/lib/run/run-screen.ts";
import { SessionSign, SIGN_SETTLES_MS, signOf } from "../src/agents/lib/session/session-sign.ts";
import { fakeClock } from "./support/time.ts";

let clock: ReturnType<typeof fakeClock> | null = null;
afterEach(() => {
  clock?.restore();
  clock = null;
});

/** Whether `promise` has resolved after the clock moves `ms`. */
async function doneAfter(promise: Promise<void>, ms: number): Promise<boolean> {
  let done = false;
  void promise.then(() => {
    done = true;
  });
  await clock?.advance(ms);
  return done;
}

test("the wait covers the list's ease and the frames that draw it", () => {
  expect(SIGN_SETTLES_MS).toBeGreaterThan(MOTION.quick);
  // In sight or not, its words, a sheet waiting, what it watches: each is part of the sign.
  const at = { quiet: false, status: "Taking a screenshot", waiting: false, watching: "screen" };
  expect(signOf(at)).not.toBe(signOf({ ...at, quiet: true }));
  expect(signOf(at)).not.toBe(signOf({ ...at, status: "Idle" }));
  expect(signOf(at)).not.toBe(signOf({ ...at, watching: null }));
  expect(signOf(at)).toBe(signOf({ ...at }));
});

test("a sign that just changed is waited out; one that stood long enough is not", async () => {
  clock = fakeClock();
  const sign = new SessionSign({ now: () => Date.now() });
  // The agent's first call: its row comes into Open now, and the picture waits for it to settle.
  expect(await doneAfter(sign.drawn("row, Taking a screenshot"), SIGN_SETTLES_MS - 1)).toBe(false);
  expect(await doneAfter(Promise.resolve(), 1)).toBe(true);
  // Another picture with nothing changed meanwhile is taken at once.
  await clock.advance(500);
  expect(await doneAfter(sign.drawn("row, Taking a screenshot"), 0)).toBe(true);
  // Its words changed a moment ago (another call): the rest of the wait.
  sign.saw("row, Opening Files");
  await clock.advance(50);
  expect(await doneAfter(sign.drawn("row, Opening Files"), SIGN_SETTLES_MS - 51)).toBe(false);
  expect(await doneAfter(Promise.resolve(), 1)).toBe(true);
});

test("the screen's picture is taken once the sign is drawn; a window's own picture doesn't wait for it", async () => {
  const runtime = mkdtempSync(join(tmpdir(), "dashi-sign-"));
  const saved = process.env.XDG_RUNTIME_DIR;
  process.env.XDG_RUNTIME_DIR = runtime;
  const steps: string[] = [];
  let drawn: () => void = () => {};
  const ctx = {
    mask: { update: async () => void steps.push("mask") },
    status: (text: string) => void steps.push(`status: ${text}`),
    signDrawn: () =>
      new Promise<void>((resolve) => {
        steps.push("sign");
        drawn = resolve;
      }),
    ui: { sheetUp: () => false },
    compositor: {
      named: async () => null,
      windows: async () => [{ id: 7, appId: "dev.dashi.files", title: "Home", focused: true }],
      capture: async ({ path }: { path: string }) => {
        steps.push("capture");
        writeFileSync(path, "png");
        return { width: 1920, height: 1200, scale: 1.75 };
      },
    },
    mayName: () => false,
  } as unknown as RunContext;
  try {
    const taking = screenHandlers.screenshot({ name: "screenshot", window: null }, ctx);
    await Promise.resolve();
    await Promise.resolve();
    // The words change, then the picture waits for the sign: no capture yet.
    expect(steps).toEqual(["status: Taking a screenshot", "sign"]);
    drawn();
    await taking;
    expect(steps).toEqual(["status: Taking a screenshot", "sign", "mask", "capture"]);
    // A window's own picture holds no sign of the agent's: it is taken at once.
    steps.length = 0;
    await screenHandlers.screenshot({ name: "screenshot", window: 7 }, ctx);
    expect(steps).not.toContain("sign");
    expect(steps).toContain("capture");
  } finally {
    if (saved === undefined) delete process.env.XDG_RUNTIME_DIR;
    else process.env.XDG_RUNTIME_DIR = saved;
    rmSync(runtime, { recursive: true, force: true });
  }
});
