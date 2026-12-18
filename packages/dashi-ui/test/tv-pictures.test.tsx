/** Pictures on a TV (D1720): the grid of tiles a picture fills, and one picture on the whole screen with its line. */

import { expect, test } from "bun:test";
import { render, View } from "@mirinjs/metal";
import { useState } from "react";
import { MOTION } from "../src/theme/index.ts";
import { TV_PICTURES, type TvKey, TvPage, TvPicture, TvPictures } from "../src/tv/index.ts";
import { slotsFor, slotsSettled } from "../src/tv/lib/slots.ts";
import { fakeHost, layOut } from "./host.ts";
import { windowKey } from "./support/controls-view.ts";
import { fakeClockEachTest, settle } from "./support/time.ts";

const clock = fakeClockEachTest();

const tiles = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ id: `p${index}`, name: `Album ${index}`, note: `${index + 1} photos`, picture: () => <View /> }));

async function grid(count: number, at: number, named: boolean) {
  const host = fakeHost();
  const root = render(
    <TvPage title="Photos" where="Albums" time="9:41" hint="Center opens" onKey={() => {}}>
      <TvPictures tiles={tiles(count)} named={named} at={at} onPress={() => {}} />
    </TvPage>,
    host.transport,
  );
  await settle();
  layOut(host, root.nodeId("tv-page"), 1920, 1080);
  await settle();
  const shows = (testID: string): boolean => root.nodeId(testID) !== undefined;
  const says = (words: string): boolean => host.last().includes(JSON.stringify(words));
  return { root, shows, says };
}

test("albums are named, two rows of them", async () => {
  const { root, shows, says } = await grid(14, 0, true);
  expect(TV_PICTURES).toMatchObject({ columns: 5, named: 2, bare: 3 });
  expect([shows("tv-picture-p0"), shows("tv-picture-p9"), shows("tv-picture-p10"), shows("tv-ring")]).toEqual([true, true, false, true]);
  expect([says("Album 3"), says("4 photos")]).toEqual([true, true]);
  root.unmount();
});

test("pictures stand alone, three rows of them, and only the rows round the ring are drawn", async () => {
  const { root, shows, says } = await grid(400, 0, false);
  expect([shows("tv-picture-p14"), shows("tv-picture-p15"), says("Album 3")]).toEqual([true, false, false]);
  root.unmount();
  const far = await grid(400, 399, false);
  // The last row and the two over it.
  expect([far.shows("tv-picture-p399"), far.shows("tv-picture-p385"), far.shows("tv-picture-p384"), far.shows("tv-picture-p0")]).toEqual([
    true,
    true,
    false,
    false,
  ]);
  far.root.unmount();
});

test("the unseen picture takes the one to show, then comes in front", () => {
  const start = { a: "one.jpg", b: "two.jpg", front: "a" } as const;
  expect(slotsFor(start, "one.jpg", "two.jpg")).toBe(start);
  // A step forward: the one ready comes in front at once, and the one that left takes the one after.
  const forward = slotsFor(start, "two.jpg", "three.jpg");
  expect(forward).toEqual({ a: "one.jpg", b: "two.jpg", front: "b" });
  expect(slotsSettled(forward, "two.jpg")).toBe(true);
  expect(slotsFor(forward, "two.jpg", "three.jpg")).toEqual({ a: "three.jpg", b: "two.jpg", front: "b" });
  // A step back: it is not ready, so it is put under first.
  const back = slotsFor(start, "zero.jpg", "one.jpg");
  expect(back).toEqual({ a: "one.jpg", b: "zero.jpg", front: "a" });
  expect(slotsFor(back, "zero.jpg", "one.jpg")).toEqual({ a: "one.jpg", b: "zero.jpg", front: "b" });
});

function picture(props: { source: string | null; ahead?: string | null; lineShown?: boolean; note?: string | null }) {
  const host = fakeHost();
  const keys: TvKey[] = [];
  const line = { name: "Beach.jpg", about: "August 3, 2026", hint: "Center plays", count: "2 of 9" };
  let update: (now: typeof props) => void = () => {};
  function Held() {
    const [now, setNow] = useState(props);
    update = setNow;
    return (
      <TvPicture
        source={now.source}
        ahead={now.ahead ?? null}
        line={line}
        lineShown={now.lineShown ?? true}
        note={now.note ?? null}
        onKey={(key) => keys.push(key)}
      />
    );
  }
  const root = render(<Held />, host.transport);
  const laidOut = async (): Promise<void> => {
    await settle();
    layOut(host, root.nodeId("tv-picture"), 1920, 1080);
    await settle();
  };
  const sources = (): string[] => [...host.last().matchAll(/"src":"([^"]+)"/g)].map((match) => match[1] ?? "");
  const says = (words: string): boolean => host.last().includes(JSON.stringify(words));
  return { host, root, keys, laidOut, sources, says, update: (now: typeof props) => update(now) };
}

test("a picture fills the screen, the next one drawn under it, with its line", async () => {
  const { host, root, keys, laidOut, sources, says } = picture({ source: "/p/two.jpg", ahead: "/p/three.jpg" });
  await laidOut();
  expect(sources()).toEqual(["/p/two.jpg", "/p/three.jpg"]);
  expect(["Beach.jpg", "August 3, 2026  ·  Center plays", "2 of 9"].filter((words) => !says(words))).toEqual([]);
  host.emit(windowKey(root.nodeId("tv-picture") ?? "", "right") as Parameters<typeof host.emit>[0]);
  host.emit(windowKey(root.nodeId("tv-picture") ?? "", "enter") as Parameters<typeof host.emit>[0]);
  await settle();
  expect(keys).toEqual([
    { kind: "move", direction: "right" },
    { kind: "choose", held: false },
  ]);
  root.unmount();
});

test("a step keeps the picture that leaves until it has gone, then readies the one after", async () => {
  const { root, laidOut, sources, update } = picture({ source: "/p/two.jpg", ahead: "/p/three.jpg" });
  await laidOut();
  update({ source: "/p/three.jpg", ahead: "/p/four.jpg" });
  await settle();
  // Three is in front; two is still there, fading.
  expect(sources()).toEqual(["/p/two.jpg", "/p/three.jpg"]);
  await clock.advance(MOTION.long);
  await settle();
  expect(sources()).toEqual(["/p/four.jpg", "/p/three.jpg"]);
  root.unmount();
});

test("a picture that can't be shown says why in its place", async () => {
  const { root, laidOut, sources, says } = picture({ source: null, note: "This picture can’t be shown" });
  await laidOut();
  expect([sources(), says("This picture can’t be shown")]).toEqual([[], true]);
  root.unmount();
});
