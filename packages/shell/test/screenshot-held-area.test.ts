/**
 * ⇧❖4 over the held screen (screenshot-area.tsx): the screen is held before
 * the overlay opens, what the selection chooses is taken from the hold (an
 * area in global points, a window with or without its shadow), and the hold
 * is let go whatever came of it. Without a hold (a recording's area) it is
 * the live screen, as before.
 */

import { expect, test } from "bun:test";
import type { ReactElement } from "react";
import { areaCapture } from "../src/screenshots/index.ts";
import type { Hold } from "../src/screenshots/lib/held.ts";
import type { Outcome } from "../src/screenshots/lib/select-state.ts";

const HOLD: Hold = {
  id: 5,
  screens: [],
  windows: [{ id: 9, frame: { x: 1940, y: 20, width: 400, height: 300 }, shadow: { x: 1900, y: 0, width: 480, height: 380 } }],
  bytes: 1,
};

function capture(outcome: Outcome, held: Hold | null) {
  const log: string[] = [];
  const opened: Array<{ windows: unknown; held: boolean }> = [];
  let finish: () => void = () => {};
  const finished = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const start = areaCapture({
    open: (_options, element, onClosed) => {
      const props = (element as ReactElement<{ windows: unknown; held: boolean; onDone(outcome: Outcome): void }>).props;
      opened.push({ windows: props.windows, held: props.held });
      queueMicrotask(() => props.onDone(outcome));
      return {
        close: () => onClosed?.(),
        exited: Promise.resolve(),
      } as never;
    },
    screen: async () => ({ output: "HDMI-A-1", origin: { x: 1920, y: 0 } }),
    hold: async () => {
      log.push("hold");
      return held;
    },
    release: (hold) => {
      log.push(`let go ${hold.id}`);
      finish();
    },
    captureArea: async (area, hold) => {
      log.push(`area ${area.x},${area.y} ${area.width}x${area.height} from ${hold?.id ?? "live"}`);
      // Nothing held: nothing to let go, so the capture is the end.
      if (!hold) finish();
    },
    captureWindow: async () => void log.push("front window"),
    captureHeldWindow: async (window, shadow, hold) => void log.push(`window ${window} shadow ${shadow} from ${hold.id}`),
    settleMs: 0,
  });
  start();
  return { log, opened, finished };
}

test("an area chosen over the hold is taken from it, in global points, and the hold let go", async () => {
  const { log, opened, finished } = capture({ kind: "area", area: { x: 10, y: 20, width: 100, height: 50 } }, HOLD);
  await finished;
  expect(log).toEqual(["hold", "area 1930,20 100x50 from 5", "let go 5"]);
  // The held windows reach the selection in the screen's own points.
  expect(opened[0]).toEqual({ windows: [{ id: 9, frame: { x: 20, y: 20, width: 400, height: 300 } }], held: true });
});

test("a held window is taken whole, ⌥ without its shadow", async () => {
  const { log, finished } = capture({ kind: "window", window: 9, shadow: false }, HOLD);
  await finished;
  expect(log).toEqual(["hold", "window 9 shadow false from 5", "let go 5"]);
});

test("cancelled, nothing is taken and the hold is let go", async () => {
  const { log, finished } = capture({ kind: "cancel" }, HOLD);
  await finished;
  expect(log).toEqual(["hold", "let go 5"]);
});

test("the screen not held, the area is taken live", async () => {
  const { log, finished } = capture({ kind: "area", area: { x: 0, y: 0, width: 10, height: 10 } }, null);
  await finished;
  expect(log).toEqual(["hold", "area 1920,0 10x10 from live"]);
});

test("⇧❖3 during a selection takes from the selection's hold, and leaves it held", async () => {
  const { heldNow, holdScreen, letGo } = await import("../src/screenshots/lib/held.ts");
  const { takeScreens } = await import("../src/screenshots/screenshots.ts");
  const asked: string[] = [];
  const compositor = {
    freeze: async () => {
      asked.push("freeze");
      return { id: 8, screens: [], windows: [], bytes: 0 };
    },
    thaw: async ({ id }: { id: number }) => void asked.push(`thaw ${id}`),
    capture: async ({ frozen, output }: { frozen?: number; output?: string }) => {
      asked.push(`capture ${output} from ${frozen}`);
      return { width: 1, height: 1, scale: 1 };
    },
  };
  const before = process.env.HOME;
  process.env.HOME = (await import("node:fs")).mkdtempSync(`${(await import("node:os")).tmpdir()}/dashi-shot-`);
  try {
    const selection = await holdScreen(compositor as never);
    await takeScreens(compositor as never, ["Virtual-1"]);
    expect(asked).toEqual(["freeze", "capture Virtual-1 from 8"]);
    expect(heldNow()?.id).toBe(8);
    letGo(compositor as never, selection);
    expect(heldNow()).toBeNull();
  } finally {
    process.env.HOME = before;
  }
});
