/**
 * The held selection's rules (selector.tsx), as a pure state machine: drag out
 * an area; once let go it stays, with handles to resize it and its inside to
 * move it; Return or a double-click inside takes it, Esc cancels. Space turns
 * to window mode: the window under the pointer is picked, a click or Return
 * takes it, whole, ⌥ without its shadow. A click with no area cancels, as
 * ever. Points are the overlay's (the screen's own).
 */

import { type Area, areaBetween, grabAt, type Handle, moveBy, type Point, resize, windowAt } from "./geometry.ts";

export type Mode = "area" | "window";

export type Phase =
  | { kind: "idle" }
  | { kind: "drawing"; start: Point; end: Point }
  | { kind: "set"; area: Area }
  | { kind: "adjusting"; grab: Handle | "inside"; from: Point; original: Area; area: Area };

export interface SelectState {
  mode: Mode;
  phase: Phase;
  /** Where the pointer is, when known. */
  pointer: Point | null;
  /** ⌥ held: a window without its shadow. */
  alt: boolean;
  /** The last press inside a set area, for a double-click. */
  lastPress: { at: Point; time: number } | null;
}

export type Outcome =
  | { kind: "area"; area: Area }
  | { kind: "window"; window: number; shadow: boolean }
  /** Window mode with nothing held: the front window, live (as before the hold). */
  | { kind: "front" }
  | { kind: "cancel" };

export interface Context {
  /** The screen, in the overlay's points. */
  bounds: Area;
  /** The held windows on this screen, top first, in the overlay's points. */
  windows: ReadonlyArray<{ id: number; frame: Area }>;
  now: number;
}

/** Two presses this close in time and place are a double-click. */
export const DOUBLE_MS = 400;
const DOUBLE_REACH = 4;

export const initialState = (): SelectState => ({ mode: "area", phase: { kind: "idle" }, pointer: null, alt: false, lastPress: null });

type Step = { state: SelectState; outcome: Outcome | null };

const stay = (state: SelectState): Step => ({ state, outcome: null });

/** The area shown now: being drawn, set, or adjusted. */
export function shownArea(state: SelectState): Area | null {
  const phase = state.phase;
  if (phase.kind === "drawing") return areaBetween(phase.start, phase.end);
  return phase.kind === "set" || phase.kind === "adjusting" ? phase.area : null;
}

/** The window window mode picks: the one under the pointer. */
export function pickedWindow(state: SelectState, ctx: Context): { id: number; frame: Area } | null {
  return state.mode === "window" && state.pointer ? windowAt(ctx.windows, state.pointer) : null;
}

export function pointerStep(state: SelectState, event: { phase: "down" | "move" | "up" | "hover"; x: number; y: number; alt?: boolean }, ctx: Context): Step {
  const at = { x: event.x, y: event.y };
  const moved: SelectState = { ...state, pointer: at, alt: event.alt ?? state.alt };
  if (moved.mode === "window") {
    if (event.phase !== "down") return stay(moved);
    const picked = pickedWindow(moved, ctx);
    return picked ? { state: moved, outcome: { kind: "window", window: picked.id, shadow: !moved.alt } } : stay(moved);
  }
  switch (event.phase) {
    case "hover":
      return stay(moved);
    case "down":
      return pressed(moved, at, ctx);
    case "move":
      return stay(dragged(moved, at, ctx));
    case "up":
      return released(moved);
  }
}

function pressed(state: SelectState, at: Point, ctx: Context): Step {
  const phase = state.phase;
  if (phase.kind === "set") {
    const grab = grabAt(phase.area, at);
    const last = state.lastPress;
    const double = grab === "inside" && last && ctx.now - last.time <= DOUBLE_MS && Math.hypot(at.x - last.at.x, at.y - last.at.y) <= DOUBLE_REACH;
    if (double) return { state, outcome: { kind: "area", area: phase.area } };
    if (grab) {
      const lastPress = grab === "inside" ? { at, time: ctx.now } : null;
      return stay({ ...state, lastPress, phase: { kind: "adjusting", grab, from: at, original: phase.area, area: phase.area } });
    }
  }
  return stay({ ...state, lastPress: null, phase: { kind: "drawing", start: at, end: at } });
}

function dragged(state: SelectState, at: Point, ctx: Context): SelectState {
  const phase = state.phase;
  if (phase.kind === "drawing") return { ...state, phase: { ...phase, end: clampPoint(at, ctx.bounds) } };
  if (phase.kind !== "adjusting") return state;
  const dx = at.x - phase.from.x;
  const dy = at.y - phase.from.y;
  const area = phase.grab === "inside" ? moveBy(phase.original, dx, dy, ctx.bounds) : resize(phase.original, phase.grab, dx, dy, ctx.bounds);
  return { ...state, phase: { ...phase, area } };
}

function released(state: SelectState): Step {
  const phase = state.phase;
  if (phase.kind === "adjusting") return stay({ ...state, phase: { kind: "set", area: phase.area } });
  if (phase.kind !== "drawing") return stay(state);
  const area = areaBetween(phase.start, phase.end);
  // A click with no area: nothing to take, as before the hold.
  return area ? stay({ ...state, phase: { kind: "set", area } }) : { state, outcome: { kind: "cancel" } };
}

export function keyStep(state: SelectState, key: "enter" | "escape" | "space", ctx: Context): Step {
  if (key === "escape") return { state, outcome: { kind: "cancel" } };
  if (key === "space") {
    if (ctx.windows.length === 0) return { state, outcome: { kind: "front" } };
    return stay({ ...state, mode: state.mode === "area" ? "window" : "area" });
  }
  if (state.mode === "window") {
    const picked = pickedWindow(state, ctx);
    return picked ? { state, outcome: { kind: "window", window: picked.id, shadow: !state.alt } } : stay(state);
  }
  const area = state.phase.kind === "set" ? state.phase.area : null;
  return area ? { state, outcome: { kind: "area", area } } : stay(state);
}

const clampPoint = (at: Point, bounds: Area): Point => ({
  x: Math.min(Math.max(at.x, bounds.x), bounds.x + bounds.width),
  y: Math.min(Math.max(at.y, bounds.y), bounds.y + bounds.height),
});
