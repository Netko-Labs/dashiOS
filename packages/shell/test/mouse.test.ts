import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { MiceStatus } from "@dashi/applet/mice";
import { type GestureActions, swipeDriver } from "../src/gestures.ts";
import { type MiceApi, type MouseButtonEvent, parseButton } from "../src/hardware/index.ts";
import { startMouse } from "../src/mouse/index.ts";
import { openLogiRuns } from "../src/mouse/lib/openlogi.ts";
import { mouseRouter, PIXELS_PER_INCH } from "../src/mouse/lib/route.ts";
import { fakeClockEachTest } from "./support/time.ts";

// D1673: the gesture button is the trackpad's three fingers, through the same swipeDriver startGestures uses:
// a press and release toggles Mission Control, held and moved up opens it, down closes it, sideways changes Desktop.

const clock = fakeClockEachTest();

const event = (phase: MouseButtonEvent["phase"], dx = 0, dy = 0, extra: Partial<MouseButtonEvent> = {}): MouseButtonEvent => ({
  mouse: "046d:b034",
  control: "c3",
  action: "overview",
  phase,
  dx,
  dy,
  dpi: 1000,
  ...extra,
});

/** The gesture button held and moved by (dx, dy) counts in ten reports, then let go. */
function gesture(route: (event: MouseButtonEvent) => void, dx: number, dy: number, dpi = 1000): void {
  route(event("down", 0, 0, { dpi }));
  for (let step = 0; step < 10; step++) route(event("move", dx / 10, dy / 10, { dpi }));
  route(event("up", 0, 0, { dpi }));
}

function rig(spaces?: GestureActions["spaces"]) {
  const overview: boolean[] = [];
  const toggled: number[] = [];
  const bindings: string[] = [];
  const shortcuts: string[] = [];
  const route = mouseRouter({
    swipe: swipeDriver({ overview: (open) => overview.push(open), ...(spaces ? { spaces } : {}) }),
    toggleOverview: () => toggled.push(1),
    binding: (name) => bindings.push(name),
    shortcut: (chord) => shortcuts.push(chord),
  });
  return { route, overview, toggled, bindings, shortcuts };
}

test("the gesture button held and moved up opens Mission Control, down closes it, as three fingers do", () => {
  const { route, overview, toggled } = rig();
  gesture(route, 0, -400);
  gesture(route, 0, 400);
  expect(overview).toEqual([true, false]);
  expect(toggled).toEqual([]);
});

test("a press and release of the gesture button toggles Mission Control", () => {
  const { route, overview, toggled } = rig();
  route(event("down"));
  route(event("up"));
  // A tremor of the hand is not a swipe.
  gesture(route, 4, -4);
  expect(toggled).toEqual([1, 1]);
  expect(overview).toEqual([]);
});

test("a click that nudges the mouse is still a click, whichever way it went (D1692)", () => {
  const held: number[] = [];
  const { route, overview, toggled } = rig({ getSnapshot: () => ({ count: 3, current: 1 }), hold: (target) => held.push(target), release: async () => {} });
  // 2.5 mm each way at 1000 DPI; the swipe's own distance is 3.
  for (const [dx, dy] of [
    [100, 0],
    [-100, 0],
    [0, 100],
    [0, -100],
  ] as const)
    gesture(route, dx, dy);
  expect(toggled).toEqual([1, 1, 1, 1]);
  expect(overview).toEqual([]);
  expect(held).toEqual([]);
  // Just past it, the swipe does what it says.
  gesture(route, 0, -125);
  expect(overview).toEqual([true]);
  expect(toggled).toHaveLength(4);
});

test("the gesture button moved sideways changes Desktop in the pointer's row, following the hand", async () => {
  const held: number[] = [];
  const released: number[] = [];
  const spaces = {
    getSnapshot: () => ({ count: 3, current: 0 }),
    hold: (target: number) => held.push(target),
    release: async (space: number) => {
      released.push(space);
    },
  };
  const { route } = rig(spaces);
  gesture(route, -600, 0);
  expect(held.length).toBeGreaterThan(0);
  expect(released).toEqual([1]);
});

test("the hand's travel is scaled by the mouse's DPI: an inch is the same swipe at any speed", () => {
  for (const dpi of [400, 1000, 4000]) {
    const { route, overview } = rig();
    // A fifth of an inch up: 100 pixels, past the swipe's distance.
    gesture(route, 0, -dpi / 5, dpi);
    expect(overview).toEqual([true]);
  }
  expect(PIXELS_PER_INCH / 5).toBeGreaterThan(60);
});

test("a press whose release was lost goes back before the next one starts", () => {
  const { route, overview, toggled } = rig();
  route(event("down"));
  route(event("move", 0, -40));
  gesture(route, 0, -400);
  expect(overview).toEqual([true]);
  expect(toggled).toEqual([]);
});

test("other actions run the keymap's bindings on the press, and a shortcut goes to the focused window", () => {
  const { route, bindings, shortcuts } = rig();
  const press = (action: string) => {
    route(event("down", 0, 0, { action, control: "53" }));
    route(event("up", 0, 0, { action, control: "53" }));
  };
  for (const action of [
    "desktop-next",
    "desktop-previous",
    "launcher",
    "volume-up",
    "volume-down",
    "volume-mute",
    "media-play-pause",
    "media-next",
    "media-previous",
  ]) {
    press(action);
  }
  press("shortcut:ctrl+shift+z");
  press("native");
  expect(bindings).toEqual([
    "space-right",
    "space-left",
    "launcher",
    "volume-up",
    "volume-down",
    "volume-mute",
    "media-play-pause",
    "media-next",
    "media-previous",
  ]);
  expect(shortcuts).toEqual(["ctrl+shift+z"]);
});

test("the service's Button JSON parses, and anything else is refused", () => {
  const raw = JSON.stringify({ mouse: "046d:b034", control: "c3", action: "overview", phase: "move", dx: -3, dy: 12, dpi: 1000 });
  expect(parseButton(raw)?.dy).toBe(12);
  expect(parseButton(JSON.stringify({ mouse: "alexk", control: "c3", action: "overview", phase: "down", dx: 0, dy: 0, dpi: null }))).toBeNull();
  expect(parseButton("{")).toBeNull();
  expect(parseButton(3)).toBeNull();
});

function fakeMice(driver: MiceStatus["driver"] = "none") {
  const calls: string[] = [];
  let status: MiceStatus = { driver, drivenBy: null, mice: [] };
  const buttons = new Set<(event: MouseButtonEvent) => void>();
  const mice: MiceApi = {
    list: async () => status,
    drive: async (other) => {
      calls.push(other);
      status = other === "openlogi" ? { driver: "other", drivenBy: "openlogi", mice: [] } : { driver: "dashi", drivenBy: null, mice: [] };
      return status;
    },
    onChanged: () => () => {},
    onButton: (listener) => {
      buttons.add(listener);
      return () => buttons.delete(listener);
    },
  };
  return { mice, calls, buttons, give: (next: MiceStatus) => (status = next) };
}

const hands = () => ({ swipe: swipeDriver({ overview: () => {} }), toggleOverview: () => {}, binding: () => {}, shortcut: () => {} });

test("the session drives the mice, lets OpenLogi have them while its agent runs, and takes them back after", async () => {
  const { mice, calls } = fakeMice();
  let runs = false;
  const stop = startMouse({ mice, hands: hands(), development: false, openLogi: async () => runs, pollMs: 5000 });
  await clock.advance(0);
  expect(calls).toEqual([""]);
  runs = true;
  await clock.advance(5000);
  expect(calls).toEqual(["", "openlogi"]);
  await clock.advance(5000);
  expect(calls).toEqual(["", "openlogi"]);
  runs = false;
  await clock.advance(5000);
  expect(calls).toEqual(["", "openlogi", ""]);
  stop();
  await clock.advance(20_000);
  expect(calls).toHaveLength(3);
});

test("a service that forgot who drives (restarted, or the CLI gave the mice back) is driven again", async () => {
  const { mice, calls, give } = fakeMice();
  startMouse({ mice, hands: hands(), development: false, openLogi: async () => false, pollMs: 5000 });
  await clock.advance(0);
  give({ driver: "other", drivenBy: "openlogi", mice: [] });
  await clock.advance(5000);
  expect(calls).toEqual(["", ""]);
});

test("a development run never drives the host's mice nor hears their buttons", async () => {
  const { mice, calls, buttons } = fakeMice();
  startMouse({ mice, hands: hands(), development: true, openLogi: async () => false });
  await clock.advance(20_000);
  expect(calls).toEqual([]);
  expect(buttons.size).toBe(0);
});

test("OpenLogi's agent is found by its process name, only among this user's processes", async () => {
  const proc = mkdtempSync(join(tmpdir(), "dashi-proc-"));
  const make = (pid: string, comm: string) => {
    mkdirSync(join(proc, pid));
    writeFileSync(join(proc, pid, "comm"), `${comm}\n`);
  };
  make("12", "bash");
  make("self", "openlogi-agent");
  const uid = process.getuid?.() ?? 0;
  expect(await openLogiRuns(proc, uid)).toBe(false);
  make("40", "openlogi-agent");
  expect(await openLogiRuns(proc, uid)).toBe(true);
  expect(await openLogiRuns(proc, uid + 1)).toBe(false);
  expect(await openLogiRuns(join(proc, "missing"), uid)).toBe(false);
});
