/**
 * The apps a remote works with a ring (television/lib/apps.ts, D1716): the shell goes by the id of the window in
 * front, so each of them names its window by the id listed there, and a film playing in Library draws no pointer
 * (its player, dashi-play, draws into an Embed of Library's window and has no window of its own).
 */

import { afterEach, expect, test } from "bun:test";
import { join } from "node:path";
import { isTvNative } from "../src/television/lib/apps.ts";
import { closeTelevision, entry, television } from "./support/television.ts";
import { settle } from "./support/time.ts";

afterEach(closeTelevision);

/** The apps with a page of their own for a TV, by their folder under `apps/`. */
const APPS = ["calendar", "files", "library", "photos", "software"];

test("each of Dashi's apps for a TV names its window by the id the shell goes by", async () => {
  for (const app of APPS) {
    const source = await Bun.file(join(import.meta.dir, `../apps/${app}/main.tsx`)).text();
    const id = /\{ id: "([^"]+)", title: /.exec(source)?.[1];
    expect(id).toBe(`dev.dashi.${app}`);
    expect(isTvNative(id)).toBe(true);
  }
  expect(isTvNative("dev.netko.toasti")).toBe(false);
  expect(isTvNative(undefined)).toBe(false);
});

test("a film playing in Library draws no pointer, however often its window is read again", async () => {
  const library = { id: 4, appId: "dev.dashi.library", state: "normal" };
  const { tv, opened, said, put } = television([library]);
  tv.show();
  await settle();
  opened[0]?.props.onApp(entry("dev.dashi.library"));
  await settle();
  expect(said).toEqual(["steps", "no arrow", "closed", "focus 4"]);
  // The film starts, pauses and ends: the player is no window, so the one in front is Library's throughout.
  await put([library]);
  await put([library]);
  expect(said.slice(4)).toEqual([]);
});
