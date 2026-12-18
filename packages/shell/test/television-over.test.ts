/** The TV's shell and a window an app opens over itself (D1720): when it closes, that app is in front again. */

import { afterEach, expect, test } from "bun:test";
import { closeTelevision, entry, television } from "./support/television.ts";
import { fakeClockEachTest, settle } from "./support/time.ts";

fakeClockEachTest();
afterEach(closeTelevision);

test("a window an app opened over itself gives way to that app again, not to the home", async () => {
  const files = { id: 5, appId: "dev.dashi.files", state: "normal" };
  const photo = { id: 6, appId: "dev.dashi.photos", state: "normal" };
  const { tv, opened, said, put } = television([files]);
  await tv.begin();
  // Files opened a picture in Photos.
  tv.opened(photo);
  await put([photo, files]);
  await put([files]);
  tv.left(photo);
  await settle();
  expect(opened).toHaveLength(0);
  expect(said).toEqual(["steps", "no arrow", "focus 5"]);
  // Files itself closed: the home.
  await put([]);
  tv.left(files);
  await settle();
  expect(opened).toHaveLength(1);
});

test("an app the home started a moment ago gets its place back too, the new window already listed in front", async () => {
  const files = { id: 5, appId: "dev.dashi.files", state: "normal" };
  const photo = { id: 6, appId: "dev.dashi.photos", state: "normal" };
  const { tv, opened, said, put } = television();
  tv.show();
  await settle();
  opened[0]?.props.onApp(entry("dev.dashi.files"));
  await settle();
  await put([files]);
  tv.opened(files);
  await settle();
  // The home still waits (OPENING_MS) when Files opens a picture.
  await put([photo, files]);
  tv.opened(photo);
  await settle();
  await put([files]);
  tv.left(photo);
  await settle();
  expect(opened).toHaveLength(1);
  expect(said.at(-1)).toBe("focus 5");
});

test("a window opened over an app that has since gone leaves for the home", async () => {
  const files = { id: 5, appId: "dev.dashi.files", state: "normal" };
  const photo = { id: 6, appId: "dev.dashi.photos", state: "normal" };
  const { tv, opened, put } = television([files]);
  await tv.begin();
  tv.opened(photo);
  await put([photo, { ...files, state: "minimized" }]);
  await put([{ ...files, state: "minimized" }]);
  tv.left(photo);
  await settle();
  expect(opened).toHaveLength(1);
});

test("the home's ring starts on the app that was left for it: the one in front, or the one whose window just closed", async () => {
  const files = { id: 5, appId: "dev.dashi.files", state: "normal" };
  const { tv, opened, put } = television([files]);
  await tv.begin();
  // The TV button over Files.
  tv.show();
  await settle();
  expect(opened[0]?.props.from).toBe("dev.dashi.files");
  // Files comes forward again from its tile, then its window closes: the snapshot no longer has it.
  opened[0]?.props.onApp(entry("dev.dashi.files"));
  await settle();
  await put([]);
  tv.left(files);
  await settle();
  expect(opened[1]?.props.from).toBe("dev.dashi.files");
});
