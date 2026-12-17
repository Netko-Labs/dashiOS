/**
 * Where windows go, as pure geometry (macOS conventions): new windows open
 * centered and a little high, cascading; tiles are halves and quarters of
 * the usable area with a small gap, and Fill is all of it with none;
 * dragging a window to a screen edge aims at a half, its ends at a quarter,
 * the menu bar at Fill. arrange.ts applies these through the compositor.
 * Every rectangle is an outer frame, title bar included.
 */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Output {
  name: string;
  /** The whole screen. */
  frame: Rect;
  /** What the menu bar and the Dock leave free. */
  usable: Rect;
  scale: number;
  /** Which screen it is across ports and sessions (display-config's `identityOf`): what a window's memory names. */
  identity?: string;
  /** The main display (Settings › Displays): an app's first window opens on it (D1630). */
  primary?: boolean;
}

/** A drag target: the pointer in `area` aims the window at `frame`. */
export interface Zone {
  area: Rect;
  frame: Rect;
}

/** How a window can be arranged: a half, a quarter, a third or two, or Fill (the whole usable area, and the app is told it is maximized). */
export const TILES = [
  "left",
  "right",
  "top",
  "bottom",
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
  "left-third",
  "center-third",
  "right-third",
  "left-two-thirds",
  "right-two-thirds",
  "fill",
] as const;
export type Tile = (typeof TILES)[number];

/** What can be asked of a window's arrangement: a tile, centered at its own size, or its own frame back. */
export const ARRANGE = [...TILES, "center", "restore"] as const;
export type Arrange = (typeof ARRANGE)[number];

/** Space between tiles, and around them. */
const GAP = 6;
/** How close to a side a drag must come. */
const EDGE = 8;
/** How far from the top or bottom a side's ends (the quarters) reach. */
const CORNER = 48;
/** How far each new window steps from the last, and after how many it starts over. */
const CASCADE = { step: 28, count: 6 };

/** The frame a tile takes in `usable`. Halves and quarters keep a gap; Fill keeps none. */
export function tileFrame(tile: Tile, usable: Rect): Rect {
  if (tile === "fill") return { ...usable };
  const inner = { x: usable.x + GAP, y: usable.y + GAP, width: usable.width - 2 * GAP, height: usable.height - 2 * GAP };
  const halfWidth = Math.floor((inner.width - GAP) / 2);
  const halfHeight = Math.floor((inner.height - GAP) / 2);
  const right = inner.x + inner.width - halfWidth;
  const bottom = inner.y + inner.height - halfHeight;
  // Thirds keep the same gap between them: three columns, and two of them joined with the gap between.
  const third = Math.floor((inner.width - 2 * GAP) / 3);
  const thirdX = (at: number): number => inner.x + at * (third + GAP);
  const rect = (x: number, y: number, width: number, height: number): Rect => ({ x, y, width, height });
  switch (tile) {
    case "left":
      return rect(inner.x, inner.y, halfWidth, inner.height);
    case "right":
      return rect(right, inner.y, halfWidth, inner.height);
    case "top":
      return rect(inner.x, inner.y, inner.width, halfHeight);
    case "bottom":
      return rect(inner.x, bottom, inner.width, halfHeight);
    case "top-left":
      return rect(inner.x, inner.y, halfWidth, halfHeight);
    case "top-right":
      return rect(right, inner.y, halfWidth, halfHeight);
    case "bottom-left":
      return rect(inner.x, bottom, halfWidth, halfHeight);
    case "bottom-right":
      return rect(right, bottom, halfWidth, halfHeight);
    case "left-third":
      return rect(thirdX(0), inner.y, third, inner.height);
    case "center-third":
      return rect(thirdX(1), inner.y, third, inner.height);
    case "right-third":
      return rect(inner.x + inner.width - third, inner.y, third, inner.height);
    case "left-two-thirds":
      return rect(inner.x, inner.y, 2 * third + GAP, inner.height);
    case "right-two-thirds":
      return rect(thirdX(1), inner.y, inner.x + inner.width - thirdX(1), inner.height);
  }
}

/** A frame of `size` centered in `usable` (Center), shrunk to fit if it must. */
export function centerFrame(size: { width: number; height: number }, usable: Rect): Rect {
  const width = Math.min(size.width, usable.width);
  const height = Math.min(size.height, usable.height);
  return { x: usable.x + Math.floor((usable.width - width) / 2), y: usable.y + Math.floor((usable.height - height) / 2), width, height };
}

/**
 * A window dragged out of a tile gets `own`'s size back under the pointer:
 * the point of the title bar that was pressed (`pointer`, in `from`) stays
 * under the pointer, at the same share of the width, as far as `own` allows.
 */
export function frameUnderPointer(from: Rect, own: { width: number; height: number }, pointer: { x: number; y: number }): Rect {
  const share = from.width > 0 ? Math.min(Math.max((pointer.x - from.x) / from.width, 0), 1) : 0.5;
  const across = Math.min(Math.round(own.width * share), own.width - 1);
  const down = Math.min(Math.max(pointer.y - from.y, 0), own.height - 1);
  return { x: Math.round(pointer.x - across), y: Math.round(pointer.y - down), width: own.width, height: own.height };
}

/** `frame` carried from one usable area to another, keeping its place in it, and fitted there. */
export function carryFrame(frame: Rect, from: Rect, to: Rect): Rect {
  return fitFrame({ ...frame, x: frame.x - from.x + to.x, y: frame.y - from.y + to.y }, to);
}

/** Drag zones for one screen, checked in order: the sides' ends (quarters),
 * the sides (halves), then the menu bar (Fill). Each says which tile it is. */
export function dragZones(output: Output): Array<Zone & { tile: Tile }> {
  const { frame: screen, usable } = output;
  const side = EDGE + 1;
  const topEnd = usable.y + CORNER + 1;
  const bottomStart = usable.y + usable.height - CORNER;
  const screenBottom = screen.y + screen.height;
  const column = (x: number) => ({
    top: { x, y: screen.y, width: side, height: topEnd - screen.y },
    middle: { x, y: topEnd, width: side, height: bottomStart - topEnd },
    bottom: { x, y: bottomStart, width: side, height: screenBottom - bottomStart },
  });
  const left = column(screen.x);
  const right = column(screen.x + screen.width - side);
  const menuBar = { x: screen.x + side, y: screen.y, width: screen.width - 2 * side, height: usable.y + 2 - screen.y };
  const zones: Array<[Rect, Tile]> = [
    [left.top, "top-left"],
    [left.bottom, "bottom-left"],
    [left.middle, "left"],
    [right.top, "top-right"],
    [right.bottom, "bottom-right"],
    [right.middle, "right"],
    [menuBar, "fill"],
  ];
  return zones.filter(([area]) => area.width > 0 && area.height > 0).map(([area, tile]) => ({ area, frame: tileFrame(tile, usable), tile }));
}

/**
 * Each tile's name and its keys, as the Window menu says them (menus/model.ts), for the snap ghost's chip (M1,
 * D1194): what the window lands as, and the keys that put it there without a drag (WI-3).
 */
export const TILE_WORDS: Readonly<Record<Tile, { name: string; keys: string }>> = {
  left: { name: "Left Half", keys: "⌃❖←" },
  right: { name: "Right Half", keys: "⌃❖→" },
  top: { name: "Top Half", keys: "⌃❖↑" },
  bottom: { name: "Bottom Half", keys: "⌃❖↓" },
  "top-left": { name: "Top Left Quarter", keys: "⌃❖← ↑" },
  "top-right": { name: "Top Right Quarter", keys: "⌃❖→ ↑" },
  "bottom-left": { name: "Bottom Left Quarter", keys: "⌃❖← ↓" },
  "bottom-right": { name: "Bottom Right Quarter", keys: "⌃❖→ ↓" },
  fill: { name: "Fill", keys: "⌃❖↩" },
  // The thirds have no keys of their own (the launcher and agents reach them).
  "left-third": { name: "Left Third", keys: "" },
  "center-third": { name: "Center Third", keys: "" },
  "right-third": { name: "Right Third", keys: "" },
  "left-two-thirds": { name: "Left Two Thirds", keys: "" },
  "right-two-thirds": { name: "Right Two Thirds", keys: "" },
};

/** Where the `count`th new window's frame goes: centered across, a third of
 * the way down (as on the Mac), each one stepping a little from the last. */
export function placeNew(size: { width: number; height: number }, usable: Rect, count: number): { x: number; y: number } {
  const offset = (count % CASCADE.count) * CASCADE.step;
  return {
    x: usable.x + Math.floor(Math.max(usable.width - size.width, 0) / 2) + offset,
    y: usable.y + Math.floor(Math.max(usable.height - size.height, 0) / 3) + offset,
  };
}

/**
 * `frame` moved and, if it must, shrunk to fit inside `usable` (after a
 * screen changed size or scale). A frame that already fits comes back as is.
 */
export function fitFrame(frame: Rect, usable: Rect): Rect {
  const width = Math.min(frame.width, usable.width);
  const height = Math.min(frame.height, usable.height);
  const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);
  return {
    x: clamp(frame.x, usable.x, usable.x + usable.width - width),
    y: clamp(frame.y, usable.y, usable.y + usable.height - height),
    width,
    height,
  };
}

/**
 * `frame` at least `least` big (an app's own minimum), as far as `usable`
 * allows: it grows from the side facing the usable area's middle, so a
 * right tile grows to the left and a bottom one upward, and stays inside.
 */
export function keepLeast(frame: Rect, least: { width: number; height: number } | undefined, usable: Rect): Rect {
  if (!least || (frame.width >= least.width && frame.height >= least.height)) return frame;
  const width = Math.max(frame.width, Math.min(least.width, usable.width));
  const height = Math.max(frame.height, Math.min(least.height, usable.height));
  const right = frame.x + frame.width / 2 > usable.x + usable.width / 2;
  const below = frame.y + frame.height / 2 > usable.y + usable.height / 2;
  const grown = {
    x: right ? frame.x + frame.width - width : frame.x,
    y: below ? frame.y + frame.height - height : frame.y,
    width,
    height,
  };
  return fitFrame(grown, usable);
}

/**
 * The screen holding `frame`'s center; when none does (the center is in the
 * gap beside a shorter screen, or past every edge), the screen nearest it.
 */
export function screenFor<S extends { frame: Rect }>(frame: Rect, screens: readonly S[]): S | null {
  const cx = frame.x + frame.width / 2;
  const cy = frame.y + frame.height / 2;
  const holding = screens.find(({ frame: screen }) => cx >= screen.x && cx < screen.x + screen.width && cy >= screen.y && cy < screen.y + screen.height);
  if (holding) return holding;
  // How far the center is from each screen's nearest edge.
  const away = ({ frame: screen }: S): number =>
    Math.hypot(Math.max(screen.x - cx, 0, cx - (screen.x + screen.width)), Math.max(screen.y - cy, 0, cy - (screen.y + screen.height)));
  return screens.reduce<S | null>((nearest, screen) => (nearest === null || away(screen) < away(nearest) ? screen : nearest), null);
}

/** The usable area of the screen holding `frame`'s center (else the nearest screen's). */
export function usableFor(frame: Rect, screens: readonly { frame: Rect; usable: Rect }[]): Rect | null {
  return screenFor(frame, screens)?.usable ?? null;
}

export const sameRect = (a: Rect, b: Rect): boolean => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

/** Whether two lists of screens have the same names, frames, usable areas, and scales. */
export const sameOutputs = (a: readonly Output[], b: readonly Output[]): boolean =>
  a.length === b.length &&
  a.every((output, index) => {
    const other = b[index];
    return (
      other !== undefined &&
      output.name === other.name &&
      output.scale === other.scale &&
      sameRect(output.frame, other.frame) &&
      sameRect(output.usable, other.usable)
    );
  });

/** The screen holding `point` (its left and top edges belong to it, its right and bottom do not); null when none does. */
export function screenAt(point: { x: number; y: number }, screens: readonly { name: string; frame: Rect }[]): string | null {
  const holding = screens.find(({ frame }) => point.x >= frame.x && point.x < frame.x + frame.width && point.y >= frame.y && point.y < frame.y + frame.height);
  return holding?.name ?? null;
}

/**
 * Where things should open: the pointer's screen, else the screen holding
 * the center of the focused window, else `undefined` (the compositor's
 * choice). With one screen there is nothing to choose, so `undefined` too.
 */
export function chooseScreen(
  screens: readonly { name: string; frame: Rect }[],
  pointer: { x: number; y: number } | null,
  focused: Rect | null,
): string | undefined {
  if (screens.length < 2) return undefined;
  if (pointer) {
    const found = screenAt(pointer, screens);
    if (found) return found;
  }
  if (focused) return screenAt({ x: focused.x + focused.width / 2, y: focused.y + focused.height / 2 }, screens) ?? undefined;
  return undefined;
}
