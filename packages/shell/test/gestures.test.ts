import { expect, test } from "bun:test";
import type { CompositorEvent } from "../src/compositor/events.ts";
import { SWIPE_FINGERS, startGestures } from "../src/gestures.ts";

// D1453: swipes of three fingers or more are the desktop's: four and five do exactly what three do (up opens
// Mission Control, down closes it, sideways changes Space), and apps no longer get them.

/** A compositor that keeps what the shell claimed and sends the swipes the test makes. */
function fakeCompositor() {
  const listeners = new Set<(event: CompositorEvent) => void>();
  const claimed: number[][] = [];
  return {
    claimed,
    gestures: async ({ swipe }: { swipe: number[] }) => {
      claimed.push(swipe);
      return {};
    },
    on: (listener: (event: CompositorEvent) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    swipe(fingers: number, dx: number, dy: number) {
      const send = (event: CompositorEvent) => {
        for (const listener of listeners) listener(event);
      };
      send({ event: "gesture", kind: "swipe", phase: "begin", fingers });
      for (let step = 0; step < 10; step++) send({ event: "gesture", kind: "swipe", phase: "update", dx: dx / 10, dy: dy / 10 });
      send({ event: "gesture", kind: "swipe", phase: "end", cancelled: false });
    },
  };
}

test("the shell claims three, four and five finger swipes, and lets them go when it stops", () => {
  const compositor = fakeCompositor();
  const stop = startGestures(compositor, { overview: () => {} });
  expect(compositor.claimed).toEqual([[3, 4, 5]]);
  expect(SWIPE_FINGERS).toEqual([3, 4, 5]);
  stop();
  expect(compositor.claimed.at(-1)).toEqual([]);
});

test("four and five fingers open and close Mission Control as three do", () => {
  for (const fingers of [3, 4, 5]) {
    const compositor = fakeCompositor();
    const overview: boolean[] = [];
    startGestures(compositor, { overview: (open) => overview.push(open) });
    compositor.swipe(fingers, 0, -200);
    compositor.swipe(fingers, 0, 200);
    expect(overview).toEqual([true, false]);
  }
});

test("four and five fingers sideways change Space as three do", async () => {
  for (const fingers of [3, 4, 5]) {
    const compositor = fakeCompositor();
    const released: number[] = [];
    const spaces = {
      getSnapshot: () => ({ count: 3, current: 0 }),
      hold: () => {},
      release: async (space: number) => {
        released.push(space);
      },
    };
    startGestures(compositor, { overview: () => {}, spaces });
    compositor.swipe(fingers, -300, 0);
    expect(released).toEqual([1]);
  }
});
