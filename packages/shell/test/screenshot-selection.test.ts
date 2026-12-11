/**
 * The held selection's rules (screenshots/lib/geometry.ts, select-state.ts):
 * dragging out an area, its handles and moving it, Return and a double-click
 * taking it, Esc cancelling, and Space's window mode taking the window under
 * the pointer, whole, with or without its shadow.
 */

import { expect, test } from "bun:test";
import { areaBetween, grabAt, moveBy, resize, windowAt } from "../src/screenshots/lib/geometry.ts";
import { type Context, DOUBLE_MS, initialState, keyStep, pointerStep, type SelectState } from "../src/screenshots/lib/select-state.ts";

const BOUNDS = { x: 0, y: 0, width: 1000, height: 800 };
const ctx = (now = 0, windows: Context["windows"] = []): Context => ({ bounds: BOUNDS, windows, now });

function run(steps: Array<[string, number, number, number?]>, windows: Context["windows"] = [], alt = false) {
  let state: SelectState = initialState();
  let outcome = null;
  for (const [phase, x, y, now = 0] of steps) {
    const step = pointerStep(state, { phase: phase as "down", x, y, alt }, ctx(now, windows));
    state = step.state;
    outcome ??= step.outcome;
  }
  return { state, outcome };
}

test("an area is between its corners in whole points, a click is none", () => {
  expect(areaBetween({ x: 30.4, y: 40 }, { x: 10, y: 10.6 })).toEqual({ x: 10, y: 11, width: 20, height: 29 });
  expect(areaBetween({ x: 10, y: 10 }, { x: 12, y: 40 })).toBeNull();
});

test("a press grabs the nearest handle within reach, else the inside, else nothing", () => {
  const area = { x: 100, y: 100, width: 200, height: 100 };
  expect(grabAt(area, { x: 103, y: 98 })).toBe("nw");
  expect(grabAt(area, { x: 200, y: 205 })).toBe("s");
  expect(grabAt(area, { x: 150, y: 150 })).toBe("inside");
  expect(grabAt(area, { x: 50, y: 50 })).toBeNull();
});

test("a handle dragged past the opposite edge flips the area, and it stays on the screen", () => {
  const area = { x: 100, y: 100, width: 200, height: 100 };
  expect(resize(area, "e", 50, 0, BOUNDS)).toEqual({ x: 100, y: 100, width: 250, height: 100 });
  expect(resize(area, "e", -260, 0, BOUNDS)).toEqual({ x: 40, y: 100, width: 60, height: 100 });
  expect(resize(area, "nw", -500, -500, BOUNDS)).toEqual({ x: 0, y: 0, width: 300, height: 200 });
});

test("moving the area keeps its size and keeps it on the screen", () => {
  const area = { x: 100, y: 100, width: 200, height: 100 };
  expect(moveBy(area, 30, -20, BOUNDS)).toEqual({ x: 130, y: 80, width: 200, height: 100 });
  expect(moveBy(area, 2000, 2000, BOUNDS)).toEqual({ x: 800, y: 700, width: 200, height: 100 });
});

test("the window under the pointer is the topmost that holds it", () => {
  const windows = [
    { id: 2, frame: { x: 50, y: 50, width: 100, height: 100 } },
    { id: 1, frame: { x: 0, y: 0, width: 500, height: 500 } },
  ];
  expect(windowAt(windows, { x: 60, y: 60 })?.id).toBe(2);
  expect(windowAt(windows, { x: 300, y: 300 })?.id).toBe(1);
  expect(windowAt(windows, { x: 600, y: 600 })).toBeNull();
});

test("a drag sets the area with handles; Return takes it", () => {
  const { state, outcome } = run([
    ["down", 100, 100],
    ["move", 300, 250],
    ["up", 300, 250],
  ]);
  expect(outcome).toBeNull();
  expect(state.phase).toEqual({ kind: "set", area: { x: 100, y: 100, width: 200, height: 150 } });
  expect(keyStep(state, "enter", ctx()).outcome).toEqual({ kind: "area", area: { x: 100, y: 100, width: 200, height: 150 } });
  expect(keyStep(state, "escape", ctx()).outcome).toEqual({ kind: "cancel" });
});

test("a click with no area cancels, as before the hold", () => {
  expect(
    run([
      ["down", 100, 100],
      ["up", 101, 101],
    ]).outcome,
  ).toEqual({ kind: "cancel" });
});

test("a set area's handle resizes it and its inside moves it", () => {
  const drawn = [
    ["down", 100, 100],
    ["move", 300, 250],
    ["up", 300, 250],
  ] as Array<[string, number, number]>;
  expect(run([...drawn, ["down", 300, 250], ["move", 350, 300], ["up", 350, 300]]).state.phase).toEqual({
    kind: "set",
    area: { x: 100, y: 100, width: 250, height: 200 },
  });
  expect(run([...drawn, ["down", 200, 150], ["move", 210, 170], ["up", 210, 170]]).state.phase).toEqual({
    kind: "set",
    area: { x: 110, y: 120, width: 200, height: 150 },
  });
  // A press outside it starts another.
  expect(run([...drawn, ["down", 600, 600], ["move", 700, 700]]).state.phase.kind).toBe("drawing");
});

test("a double-click inside the area takes it; two slow clicks don't", () => {
  const drawn = [
    ["down", 100, 100, 0],
    ["move", 300, 250, 0],
    ["up", 300, 250, 0],
  ] as Array<[string, number, number, number]>;
  const quick = run([...drawn, ["down", 200, 150, 1000], ["up", 200, 150, 1050], ["down", 201, 151, 1000 + DOUBLE_MS - 1]]);
  expect(quick.outcome).toEqual({ kind: "area", area: { x: 100, y: 100, width: 200, height: 150 } });
  const slow = run([...drawn, ["down", 200, 150, 1000], ["up", 200, 150, 1050], ["down", 200, 150, 1000 + DOUBLE_MS + 1]]);
  expect(slow.outcome).toBeNull();
});

test("Space turns to window mode: a click takes the window under the pointer, ⌥ without its shadow", () => {
  const windows = [{ id: 7, frame: { x: 0, y: 0, width: 400, height: 300 } }];
  const toWindow = keyStep(initialState(), "space", ctx(0, windows));
  expect(toWindow.state.mode).toBe("window");
  const hovered = pointerStep(toWindow.state, { phase: "hover", x: 50, y: 50 }, ctx(0, windows));
  expect(keyStep(hovered.state, "enter", ctx(0, windows)).outcome).toEqual({ kind: "window", window: 7, shadow: true });
  expect(pointerStep(hovered.state, { phase: "down", x: 50, y: 50, alt: true }, ctx(0, windows)).outcome).toEqual({ kind: "window", window: 7, shadow: false });
  // Nothing under the pointer: nothing taken.
  expect(pointerStep(toWindow.state, { phase: "down", x: 900, y: 700 }, ctx(0, windows)).outcome).toBeNull();
  // Space again: back to an area.
  expect(keyStep(toWindow.state, "space", ctx(0, windows)).state.mode).toBe("area");
});

test("with nothing held, Space takes the front window live, as before", () => {
  expect(keyStep(initialState(), "space", ctx()).outcome).toEqual({ kind: "front" });
});
