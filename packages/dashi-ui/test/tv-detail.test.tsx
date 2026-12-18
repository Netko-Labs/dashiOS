/** One thing's page on a TV, and a page's question (D1718): what they say, where the ring is, and its steps. */

import { expect, test } from "bun:test";
import { render, View } from "@mirinjs/metal";
import { rowMove, TvDetail, TvPage, TvQuestion } from "../src/tv/index.ts";
import { fakeHost, layOut } from "./host.ts";
import { settle } from "./support/time.ts";

test("the ring steps along a row of buttons and stops at its ends", () => {
  expect(rowMove(0, "right", 3)).toBe(1);
  expect(rowMove(2, "right", 3)).toBe(2);
  expect(rowMove(0, "left", 3)).toBe(0);
  expect(rowMove(1, "up", 3)).toBe(1);
  expect(rowMove(1, "down", 3)).toBe(1);
  // A row that got shorter brings the ring back in; one with nothing keeps it at the start.
  expect(rowMove(5, "left", 2)).toBe(0);
  expect(rowMove(0, "right", 0)).toBe(0);
});

async function shown(children: React.ReactNode) {
  const host = fakeHost();
  const root = render(
    <TvPage title="VLC" where="Packages" time="9:41" hint="Center chooses" onKey={() => {}}>
      {children}
    </TvPage>,
    host.transport,
  );
  await settle();
  layOut(host, root.nodeId("tv-page"), 1920, 1080);
  await settle();
  const shows = (testID: string): boolean => root.nodeId(testID) !== undefined;
  const says = (words: string): boolean => host.last().includes(JSON.stringify(words));
  return { root, host, shows, says };
}

const BUTTONS = [
  { id: "update", words: "Update" },
  { id: "open", words: "Open" },
  { id: "remove", words: "Remove…" },
];

test("a thing's page says what it is, its facts and what can be done, the ring on one button", async () => {
  const pressed: number[] = [];
  const { root, host, shows, says } = await shown(
    <TvDetail
      picture={() => <View testID="its-picture" />}
      summary="Plays almost any video"
      byline="VideoLAN"
      status="Installed for you"
      buttons={BUTTONS}
      at={1}
      onPress={(index) => pressed.push(index)}
      facts={[
        { label: "Version", value: "3.0.21" },
        { label: "Size", value: "310 MB" },
        { label: "License", value: "GPL" },
        { label: "Updated", value: "Nov 3" },
        { label: "Fifth", value: "left out" },
      ]}
      body={["It plays files.", "And discs."]}
    />,
  );
  expect(
    ["Plays almost any video", "VideoLAN", "Installed for you", "Version", "310 MB", "Update", "Remove…", "It plays files. And discs."].filter(
      (words) => !says(words),
    ),
  ).toEqual([]);
  // Four facts side by side; no bar while nothing is being done; one ring.
  expect([says("Fifth"), shows("its-picture"), shows("tv-detail-progress"), shows("tv-ring")]).toEqual([false, true, false, true]);
  host.emit({ type: "press", nodeId: root.nodeId("tv-choice-remove") ?? "" } as Parameters<typeof host.emit>[0]);
  expect(pressed).toEqual([2]);
  root.unmount();
});

test("a change under way has a bar beside its words", async () => {
  const { root, shows, says } = await shown(
    <TvDetail
      picture={() => <View />}
      summary="VLC"
      byline=""
      status="Installing 42%"
      progress={0.42}
      buttons={[{ id: "stop", words: "Stop" }]}
      at={0}
      onPress={() => {}}
      facts={[]}
      body={[]}
    />,
  );
  expect([says("Installing 42%"), shows("tv-detail-progress"), shows("tv-choice-stop")]).toEqual([true, true, true]);
  root.unmount();
});

test("a question says its lines over its answers", async () => {
  const { root, shows, says } = await shown(
    <TvQuestion
      question="Remove “VLC”?"
      lines={["The app is taken off this TV."]}
      buttons={[
        { id: "cancel", words: "Cancel" },
        { id: "yes", words: "Remove" },
      ]}
      at={0}
      onPress={() => {}}
    />,
  );
  expect([says("Remove “VLC”?"), says("The app is taken off this TV."), shows("tv-choice-cancel"), shows("tv-choice-yes"), shows("tv-detail")]).toEqual([
    true,
    true,
    true,
    true,
    false,
  ]);
  root.unmount();
});
