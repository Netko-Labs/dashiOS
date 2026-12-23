/** What slides on the login screen (LK-13): stepped by the clock, turned midway from where it is, still under Reduce Motion. */

import { expect, test } from "bun:test";
import { render, Text } from "@mirinjs/metal";
import { useState } from "react";
import { useGlide } from "../src/sign-in/lib/glide.ts";
import { fakeHost } from "./host.ts";
import { fakeClockEachTest, settle } from "./support/time.ts";

const clock = fakeClockEachTest();
const mix = (from: number, to: number, t: number): number => from + (to - from) * t;

/** Something drawn at 0 that `go` sends elsewhere, and where it is drawn. */
function probe(still: boolean) {
  const seen = { drawn: -1, go: (_to: number): void => {} };
  function Probe() {
    const [to, setTo] = useState(0);
    seen.go = setTo;
    seen.drawn = useGlide({ target: to, id: String(to), between: mix, ms: 240, still });
    return <Text>probe</Text>;
  }
  return { seen, root: render(<Probe />, fakeHost().transport) };
}

test("it starts there, eases to a new target, turns from where it is drawn, and stops ticking", async () => {
  const { seen, root } = probe(false);
  await settle();
  expect(seen.drawn).toBe(0);
  seen.go(100);
  await clock.advance(120, 16);
  const midway = seen.drawn;
  expect(midway).toBeGreaterThan(50);
  expect(midway).toBeLessThan(100);
  seen.go(0);
  await clock.advance(16, 16);
  expect(Math.abs(seen.drawn - midway)).toBeLessThan(30);
  await clock.advance(400, 16);
  expect(seen.drawn).toBe(0);
  const waiting = clock.pending();
  await clock.advance(400, 16);
  expect(clock.pending()).toBe(waiting);
  root.unmount();
});

test("Reduce Motion: there at once", async () => {
  const { seen, root } = probe(true);
  await settle();
  seen.go(100);
  await settle();
  expect(seen.drawn).toBe(100);
  root.unmount();
});
