/**
 * The held selection's geometry (screenshot-area.tsx): the area between two
 * corners, its handles, moving and resizing it inside the screen, and the
 * held window under a point. Pure: points and areas in the overlay's own
 * coordinates (the screen's, from its top-left).
 */

export interface Point {
  x: number;
  y: number;
}

export interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A drag shorter than this either way is a click, not an area. */
export const MIN_DRAG = 4;

/** How far from a handle's middle a press still takes it, in points. */
export const HANDLE_REACH = 8;

export type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

/** The handles, clockwise from the top-left corner. */
export const HANDLES: readonly Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

/** The area between two corners, in whole points; null for a click. */
export function areaBetween(start: Point, end: Point): Area | null {
  const x = Math.round(Math.min(start.x, end.x));
  const y = Math.round(Math.min(start.y, end.y));
  const width = Math.round(Math.max(start.x, end.x)) - x;
  const height = Math.round(Math.max(start.y, end.y)) - y;
  return width < MIN_DRAG || height < MIN_DRAG ? null : { x, y, width, height };
}

/** Where `handle` sits on `area`: its middle. */
export function handlePoint(area: Area, handle: Handle): Point {
  const x = handle.includes("w") ? area.x : handle.includes("e") ? area.x + area.width : area.x + area.width / 2;
  const y = handle.startsWith("n") ? area.y : handle.startsWith("s") ? area.y + area.height : area.y + area.height / 2;
  return { x, y };
}

export const contains = (area: Area, at: Point): boolean => at.x >= area.x && at.x < area.x + area.width && at.y >= area.y && at.y < area.y + area.height;

/** What a press at `at` takes: a handle (the nearest within reach), the inside (to move it), or nothing. */
export function grabAt(area: Area, at: Point, reach: number = HANDLE_REACH): Handle | "inside" | null {
  let best: { handle: Handle; distance: number } | null = null;
  for (const handle of HANDLES) {
    const point = handlePoint(area, handle);
    const distance = Math.max(Math.abs(point.x - at.x), Math.abs(point.y - at.y));
    if (distance <= reach && (!best || distance < best.distance)) best = { handle, distance };
  }
  if (best) return best.handle;
  return contains(area, at) ? "inside" : null;
}

/** `area` with `handle` dragged by (dx, dy), kept inside `bounds`; dragged past the opposite edge it flips. */
export function resize(area: Area, handle: Handle, dx: number, dy: number, bounds: Area): Area {
  let left = area.x;
  let top = area.y;
  let right = area.x + area.width;
  let bottom = area.y + area.height;
  if (handle.includes("w")) left += dx;
  if (handle.includes("e")) right += dx;
  if (handle.startsWith("n")) top += dy;
  if (handle.startsWith("s")) bottom += dy;
  const clampX = (v: number) => Math.min(Math.max(v, bounds.x), bounds.x + bounds.width);
  const clampY = (v: number) => Math.min(Math.max(v, bounds.y), bounds.y + bounds.height);
  const x0 = Math.round(clampX(Math.min(left, right)));
  const x1 = Math.round(clampX(Math.max(left, right)));
  const y0 = Math.round(clampY(Math.min(top, bottom)));
  const y1 = Math.round(clampY(Math.max(top, bottom)));
  return { x: x0, y: y0, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0) };
}

/** `area` moved by (dx, dy), its size kept, inside `bounds`. */
export function moveBy(area: Area, dx: number, dy: number, bounds: Area): Area {
  const x = Math.min(Math.max(area.x + dx, bounds.x), bounds.x + bounds.width - area.width);
  const y = Math.min(Math.max(area.y + dy, bounds.y), bounds.y + bounds.height - area.height);
  return { ...area, x: Math.round(x), y: Math.round(y) };
}

/** The wash's four bands round `area`: above, below, and either side of it. */
export function washAround(area: Area): Array<{ key: string; left: number; top: number; width?: number; height?: number; right?: number; bottom?: number }> {
  return [
    { key: "above", left: 0, right: 0, top: 0, height: area.y },
    { key: "below", left: 0, right: 0, top: area.y + area.height, bottom: 0 },
    { key: "left", left: 0, top: area.y, width: area.x, height: area.height },
    { key: "right", left: area.x + area.width, right: 0, top: area.y, height: area.height },
  ];
}

/** The topmost of `windows` (top first) whose frame holds `at`. */
export function windowAt<W extends { frame: Area }>(windows: readonly W[], at: Point): W | null {
  return windows.find((window) => contains(window.frame, at)) ?? null;
}

/** `area` moved by (-origin): from global points to a screen's own. */
export const toLocal = (area: Area, origin: Point): Area => ({ ...area, x: area.x - origin.x, y: area.y - origin.y });
