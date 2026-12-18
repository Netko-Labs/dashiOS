/** While the lock is up, the person coming back (input after a short pause) reaches to sign in (LK-4). */

import { expect, test } from "bun:test";
import type { CompositorEvent } from "../src/compositor/events.ts";
import { IdlePolicy } from "../src/idle.ts";
import { fakeCompositor } from "./support/compositor.ts";

function idleHost() {
  const listeners = new Set<(event: CompositorEvent) => void>();
  const sent: Array<[string, unknown]> = [];
  const host = fakeCompositor(
    async (method, params) => {
      sent.push([method, params]);
      return {};
    },
    {
      on: (listener: (event: CompositorEvent) => void) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
  );
  const emit = (event: CompositorEvent): void => {
    for (const listener of listeners) listener(event);
  };
  return { host, sent, emit };
}

test("a short pause counts while the lock watches for the person's return, and their next input says they are back", async () => {
  const fake = idleHost();
  const idle = new IdlePolicy(fake.host);
  let back = 0;
  idle.onActive = () => back++;
  await idle.blankAfter(300);
  await idle.watchReturn(2);
  expect(fake.sent.at(-1)).toEqual(["idle", { timeouts: [300, 2] }]);
  fake.emit({ event: "idle", seconds: 2 });
  fake.emit({ event: "active" });
  expect(back).toBe(1);
  // The short pause never blanks the screens.
  expect(fake.sent.filter(([method]) => method === "power")).toEqual([]);
  await idle.watchReturn(0);
  expect(fake.sent.at(-1)).toEqual(["idle", { timeouts: [300] }]);
  idle.stop();
});
