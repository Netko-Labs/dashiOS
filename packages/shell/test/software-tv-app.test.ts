/** Packages on a TV (D1718): an app's page and its buttons, what is asked first, Updates, and what is said when it fails. */

import { expect, test } from "bun:test";
import type { Operation } from "../apps/software/lib/model.ts";
import { updateTiles } from "../apps/software/lib/tv/places.ts";
import { BACK, CENTER, installedApp, MOVE, packages } from "./support/tv-packages.ts";

test("an app's page gets it with one press, and says how far that is", async () => {
  const { said, set, view, press, names } = packages();
  await press(CENTER, CENTER);
  const { scene } = view();
  expect([view().title, view().where, view().hint]).toEqual(["VLC", "Packages  ›  Recommended", "Center chooses  ·  Back goes up"]);
  expect(scene.kind === "app" && [scene.page.summary, scene.page.byline, scene.page.status]).toEqual([
    "VLC, in a line",
    "Its makers  ·  Verified by Flathub",
    null,
  ]);
  expect(scene.kind === "app" && scene.page.facts.map((fact) => `${fact.label} ${fact.value}`)).toEqual([
    "Version 3.0.21",
    "Updated Nov 3, 2026",
    "Size 310 MB",
    "License GPL-3.0-or-later",
  ]);
  expect(names()).toEqual(["Get"]);
  await press(CENTER);
  expect(said).toEqual(["install org.videolan.VLC"]);
  const running: Operation = {
    key: "install:org.videolan.VLC",
    kind: "install",
    id: "org.videolan.VLC",
    name: "VLC",
    status: "running",
    progress: { fraction: 0.42, label: "" },
  };
  set({ operations: [running] });
  const busy = view().scene;
  expect(busy.kind === "app" && [busy.page.status, busy.page.progress]).toEqual(["Installing 42%", 0.42]);
  expect(names()).toEqual(["Stop"]);
  await press(CENTER);
  expect(said.at(-1)).toBe("cancel install:org.videolan.VLC");
  // In a grid the bottom line says what is running.
  await press(BACK);
  expect(view().hint).toBe("Installing VLC 42%");
});

test("an installed app opens, updates, and is removed only after a yes", async () => {
  const { said, set, view, press, names, at } = packages();
  const vlc = installedApp("org.videolan.VLC", "VLC");
  set({ installed: [vlc, installedApp("io.mpv.Mpv", "mpv", "system")], appUpdates: [{ ...vlc, version: "3.0.21", downloadSize: null }] });
  expect(names()[6]).toBe("Updates · 1");
  await press(MOVE("down"), CENTER);
  expect([view().title, names()]).toEqual(["Installed", ["mpv", "VLC"]]);
  await press(MOVE("right"), CENTER);
  expect(names()).toEqual(["Update", "Open", "Remove…"]);
  await press(CENTER, MOVE("right"), CENTER, MOVE("right"), CENTER);
  expect(said).toEqual(["update user org.videolan.VLC", "open org.videolan.VLC"]);
  // The ring starts on Cancel: a press too many removes nothing.
  expect([view().scene.kind, names(), at(), view().hint]).toEqual(["ask", ["Cancel", "Remove"], 0, "Center chooses  ·  Back cancels"]);
  await press(CENTER);
  expect([view().scene.kind, said.length]).toEqual(["app", 2]);
  await press(CENTER, MOVE("right"), CENTER);
  expect(said.at(-1)).toBe("remove org.videolan.VLC");
  await press(CENTER, BACK);
  expect([view().scene.kind, said.at(-1)]).toEqual(["app", "remove org.videolan.VLC"]);
});

test("an app that reaches far says why before it is got", async () => {
  const { said, view, press, names } = packages({ far: true });
  await press(CENTER, CENTER);
  expect(names()).toEqual(["Get…"]);
  await press(CENTER);
  const { scene } = view();
  expect(scene.kind === "ask" && [scene.question, scene.lines.length]).toEqual(["Get “VLC”?", 2]);
  await press(BACK);
  expect([view().scene.kind, said]).toEqual(["app", []]);
  await press(CENTER, MOVE("right"), CENTER);
  expect(said).toEqual(["install org.videolan.VLC"]);
});

test("Updates has every app at once, each app, the system after a yes, and the restart", async () => {
  const { said, set, view, press, names } = packages();
  const apps = [installedApp("org.videolan.VLC", "VLC"), installedApp("io.mpv.Mpv", "mpv", "system")];
  const pack = { name: "kernel-core", version: "7.3", arch: "aarch64", repo: "fedora", kind: "Security" };
  set({
    installed: apps,
    appUpdates: apps.map((app) => ({ ...app, downloadSize: null })),
    system: { updates: [pack, pack], restartCauses: [pack] },
    restartNeeded: true,
  });
  await press(MOVE("down"), MOVE("right"), CENTER);
  expect([view().title, names()]).toEqual(["Updates", ["Update all apps", "VLC", "mpv", "System · 2", "Restart to finish"]]);
  await press(CENTER);
  expect(said).toEqual(["update user *", "update system *"]);
  await press(MOVE("right"), MOVE("right"), MOVE("right"), CENTER);
  const { scene } = view();
  expect(scene.kind === "ask" && [scene.question, scene.lines.length, names()]).toEqual(["Update the system?", 2, ["Cancel", "Update"]]);
  await press(MOVE("right"), CENTER);
  expect(said.at(-1)).toBe("update system");
  await press(MOVE("right"), CENTER, MOVE("right"), CENTER);
  expect(said.at(-1)).toBe("restart");
  // One update alone has no "all" above it; nothing waiting says so.
  expect(
    updateTiles({ installed: apps, appUpdates: [{ ...apps[0], downloadSize: null }] as never, system: null, restartNeeded: false }).map((tile) => tile.name),
  ).toEqual(["VLC"]);
  set({ appUpdates: [], system: { updates: [], restartCauses: [] }, restartNeeded: false });
  const empty = view().scene;
  expect(empty.kind === "grid" && empty.note).toBe("Everything is up to date");
});

test("a change that failed is said in the page's place, and OK puts the page back", async () => {
  const { set, view, press, names } = packages();
  await press(CENTER);
  set({ failure: { title: "“VLC” wasn’t installed", message: "There isn’t enough room on the disk.", details: null } });
  const { scene } = view();
  expect(scene.kind === "ask" && [scene.question, scene.lines, names()]).toEqual(["“VLC” wasn’t installed", ["There isn’t enough room on the disk."], ["OK"]]);
  expect(view().hint).toBe("Center or Back goes back to the page");
  await press(CENTER);
  expect([view().scene.kind, view().title]).toEqual(["grid", "Recommended"]);
});

test("offline, a shelf says so, and what is installed still has its page", async () => {
  const { set, view, press, names } = packages({ offline: true });
  set({ installed: [installedApp("org.videolan.VLC", "VLC")] });
  await press(MOVE("right"), CENTER);
  const shelf = view().scene;
  expect(shelf.kind === "grid" && shelf.note).toBe("You’re offline. This shelf comes back when you’re online.");
  await press(BACK, MOVE("left"), MOVE("down"), CENTER, CENTER);
  const { scene } = view();
  expect(scene.kind === "app" && [scene.page.summary, scene.page.status, scene.page.facts.map((fact) => fact.value)]).toEqual([
    "VLC, installed",
    "Installed for you",
    ["3.0.20", "200 MB", "flathub"],
  ]);
  expect(names()).toEqual(["Open", "Remove…"]);
});
