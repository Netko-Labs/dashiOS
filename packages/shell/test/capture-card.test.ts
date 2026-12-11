/**
 * The capture card's pure parts (screenshots/card/lib): its stack and its
 * time, the Save to menu's folders, moving a capture (a name already there
 * takes the next free one), its settings, and where its parts sit.
 */

import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { folderLabel, moveShot, savedLine, standardFolders, withRecent } from "../src/screenshots/card/lib/folders.ts";
import { cardRect, menuRect, PICTURE_MAX, PICTURE_MIN, pictureHeight, SURFACE_HEIGHT } from "../src/screenshots/card/lib/layout.ts";
import {
  bringForward,
  isSwipeAway,
  movedShot,
  peeksOf,
  pushShot,
  resumeCountdown,
  type Shot,
  shareLeft,
  startCountdown,
  stopCountdown,
  TUCK_MS,
  timeLeft,
  withoutShot,
} from "../src/screenshots/card/lib/stack.ts";
import { hex, loupePlace, middleColour } from "../src/screenshots/lib/loupe.tsx";
import { readPrefs, writePrefs } from "../src/screenshots/lib/prefs.ts";

const shot = (id: number): Shot => ({ id, path: `/home/alexk/Pictures/Screenshots/${id}.png`, width: 1600, height: 900, copied: true });

let dir = "";
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "dashi-card-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

test("the newest capture is in front, two peek out behind it", () => {
  const stack = [1, 2, 3, 4].reduce<Shot[]>((shots, id) => pushShot(shots, shot(id)), []);
  expect(stack.map((each) => each.id)).toEqual([4, 3, 2, 1]);
  expect(peeksOf(stack).map((each) => each.id)).toEqual([3, 2]);
  expect(bringForward(stack, 2).map((each) => each.id)).toEqual([2, 4, 3, 1]);
  expect(withoutShot(stack, 4).map((each) => each.id)).toEqual([3, 2, 1]);
  expect(movedShot(stack, 3, "/home/alexk/Desktop/3.png").find((each) => each.id === 3)?.path).toBe("/home/alexk/Desktop/3.png");
});

test("the time stops while the pointer is on the card and runs on from there", () => {
  let countdown = startCountdown(1000);
  expect(timeLeft(countdown, 2000)).toBe(TUCK_MS - 1000);
  countdown = stopCountdown(countdown, 3000);
  expect(timeLeft(countdown, 60_000)).toBe(TUCK_MS - 2000);
  countdown = resumeCountdown(countdown, 60_000);
  expect(timeLeft(countdown, 61_000)).toBe(TUCK_MS - 3000);
  expect(shareLeft(countdown, 61_000)).toBeCloseTo(0.5);
  expect(timeLeft(countdown, 70_000)).toBe(0);
});

test("a swipe to the right dismisses; a short one or one downwards doesn't", () => {
  expect(isSwipeAway(80, 10)).toBe(true);
  expect(isSwipeAway(30, 0)).toBe(false);
  expect(isSwipeAway(80, 70)).toBe(false);
  expect(isSwipeAway(-80, 0)).toBe(false);
});

test("the Save to menu's four, from the person's own folders", () => {
  const folders = standardFolders("/home/alexk/Pictures/Screenshots", [{ name: "DESKTOP", path: "/home/alexk/Schreibtisch" }], "/home/alexk");
  expect(folders).toEqual([
    { label: "Screenshots", path: "/home/alexk/Pictures/Screenshots" },
    { label: "Desktop", path: "/home/alexk/Schreibtisch" },
    { label: "Documents", path: "/home/alexk/Documents" },
    { label: "Downloads", path: "/home/alexk/Downloads" },
  ]);
  // Recent: the newest first, three at most, never one of the four.
  expect(withRecent(["/a", "/b", "/c"], "/d", folders)).toEqual(["/d", "/a", "/b"]);
  expect(withRecent(["/a", "/b"], "/b", folders)).toEqual(["/b", "/a"]);
  expect(withRecent(["/a"], "/home/alexk/Downloads", folders)).toEqual(["/a"]);
  expect(folderLabel("/home/alexk/Developer/dashiOS/docs/assets", "/home/alexk")).toBe("dashiOS › docs › assets");
  expect(folderLabel("/mnt/usb", "/home/alexk")).toBe("mnt › usb");
  expect(savedLine("/home/alexk/Schreibtisch", folders, "/home/alexk", true)).toBe("Saved in Desktop and copied");
  expect(savedLine("/home/alexk/Work", folders, "/home/alexk", false)).toBe("Saved in Work");
});

test("moving a capture to a folder with that name already in it takes the next free name", async () => {
  const from = join(dir, "from");
  const to = join(dir, "to");
  mkdirSync(from);
  mkdirSync(to);
  const name = "Screenshot 2026-12-11 at 10.00.00.png";
  writeFileSync(join(from, name), "png");
  writeFileSync(join(to, name), "older");
  const moved = await moveShot(join(from, name), to);
  expect(moved).not.toBe(join(to, name));
  expect(moved.startsWith(to)).toBe(true);
  expect(existsSync(moved)).toBe(true);
  expect(existsSync(join(from, name))).toBe(false);
  // Moved where it already is: the same path.
  expect(await moveShot(moved, to)).toBe(moved);
});

test("the screenshots' settings: the card on, the default folder, until settings.json says", () => {
  const path = join(dir, "settings.json");
  expect(readPrefs(path)).toEqual({ thumbnail: true, folder: null, recent: [] });
  expect(writePrefs({ thumbnail: false, folder: "/home/alexk/Desktop", recent: ["/home/alexk/Work"] }, path)).toBe(true);
  expect(readPrefs(path)).toEqual({ thumbnail: false, folder: "/home/alexk/Desktop", recent: ["/home/alexk/Work"] });
  writePrefs({ folder: null }, path);
  expect(readPrefs(path).folder).toBeNull();
  // A relative folder is no folder.
  writeFileSync(path, JSON.stringify({ screenshots: { folder: "Desktop" } }));
  expect(readPrefs(path).folder).toBeNull();
});

test("the card's picture keeps the capture's shape between its bounds; the menu opens above the card", () => {
  expect(pictureHeight(1600, 900)).toBe(Math.round((260 * 900) / 1600));
  expect(pictureHeight(400, 2000)).toBe(PICTURE_MAX);
  expect(pictureHeight(4000, 200)).toBe(PICTURE_MIN);
  const card = cardRect(pictureHeight(1600, 900), 2);
  expect(card.y + card.height).toBeLessThan(SURFACE_HEIGHT);
  const menu = menuRect(["item", "item", "separator", "item"], card);
  expect(menu.y + menu.height).toBeLessThanOrEqual(card.y);
  expect(menu.y).toBeGreaterThanOrEqual(0);
});

test("the loupe's colour is its middle pixel's, and it stays on the screen", () => {
  expect(hex(0x0a0b0c)).toBe("#0A0B0C");
  expect(middleColour({ width: 3, height: 3, rgb: [0, 0, 0, 0, 0xff8800, 0, 0, 0, 0] })).toBe("#FF8800");
  expect(middleColour(null)).toBeNull();
  const near = loupePlace({ x: 10, y: 10 }, 1000, 800);
  expect(near.x).toBeGreaterThan(10);
  const corner = loupePlace({ x: 990, y: 790 }, 1000, 800);
  expect(corner.x).toBeLessThan(990);
  expect(corner.y).toBeLessThan(790);
  // Below the pointer, it clears the selection's chips (they hang 6 + 22 under its edge).
  expect(near.y).toBeGreaterThanOrEqual(10 + 6 + 22);
});
