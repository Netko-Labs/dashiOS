/** The TV's main screen (D1754): the scale the shell sets as it starts is heard, however soon it comes. */

import { expect, test } from "bun:test";
import type { CompositorEvent } from "../src/compositor/index.ts";
import { MainScreen, type ScreensSource } from "../src/television/lib/main-screen.ts";
import { settle } from "./support/time.ts";

type Outputs = Awaited<ReturnType<ScreensSource["outputs"]>>;

/** A 1080p screen: its pixels before the shell sets its scale, its points after (1.5). */
const PIXELS = { x: 0, y: 0, width: 1920, height: 1080 };
const POINTS = { x: 0, y: 0, width: 1280, height: 720 };
const outputsAt = (frame: typeof PIXELS) => [{ name: "HDMI-A-1", primary: true, frame }] as unknown as Outputs;

/**
 * A compositor whose scale lands as the first `outputs` is answered: the change is told in the same read, before an
 * `await` on that answer goes on, as dashi-comp's socket gives them.
 */
function startingCompositor() {
  const listeners = new Set<(event: CompositorEvent) => void>();
  let frame = PIXELS;
  const source: ScreensSource = {
    outputs: () => {
      const answer = Promise.resolve(outputsAt(frame));
      if (frame === PIXELS) {
        frame = POINTS;
        for (const listener of listeners) listener({ event: "outputs-changed" } as CompositorEvent);
      }
      return answer;
    },
    on: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return { source, listeners };
}

test("the scale set as the shell starts is heard, even in the first answer's read", async () => {
  const { source } = startingCompositor();
  const screens = new MainScreen(source);
  await screens.start();
  await settle();
  expect(screens.getSnapshot()?.frame).toEqual(POINTS);
  screens.close();
});

test("whoever follows the main screen is told when it changes, and the latest reading wins", async () => {
  const { source, listeners } = startingCompositor();
  const screens = new MainScreen(source);
  const told: (typeof POINTS | undefined)[] = [];
  screens.subscribe(() => told.push(screens.getSnapshot()?.frame));
  await screens.start();
  await settle();
  expect(told.at(-1)).toEqual(POINTS);
  // A change that reads the same screen tells no one.
  const before = told.length;
  for (const listener of listeners) listener({ event: "outputs-changed" } as CompositorEvent);
  await settle();
  expect(told.length).toBe(before);
  screens.close();
  expect(listeners.size).toBe(0);
});
