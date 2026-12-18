/**
 * ⇧❖4: drag out an area of the screen to capture. The screen is held still
 * first (IPC `freeze`, lib/held.ts), so menus stay open, hovers stay and
 * videos stop, and the selection (lib/selector.tsx) runs over the still: the
 * loupe, handles, and Space for window mode. What it chooses is taken from
 * the still (`capture {frozen}`), and the hold let go. When the screen can't
 * be held, or for a recording's area (`hold` not given), the selection runs
 * over the live screen as before: its overlay closes before the capture, so
 * it isn't in the picture. Nothing here is glass (GL-6): a capture shows what
 * it takes (frost-objects 26; decisions.md D815, D1520).
 */

import type { NativeHostOptions } from "@mirinjs/metal";
import type { Output } from "../compositor/index.ts";
import { screensOf } from "../displays.ts";
import { choosePrimary } from "../menubar/menubars.ts";
import type { OpenOverlay } from "../overlay.tsx";
import { type Area, type Point, toLocal } from "./lib/geometry.ts";
import type { Hold } from "./lib/held.ts";
import type { Pixels } from "./lib/loupe.tsx";
import type { Outcome } from "./lib/select-state.ts";
import { Selector } from "./lib/selector.tsx";

const SURFACE: NonNullable<NativeHostOptions["surface"]> = {
  layer: "overlay",
  anchor: ["top", "bottom", "left", "right"],
  // Over the menu bar and the Dock: the whole screen is fair game.
  exclusiveZone: -1,
  keyboard: "exclusive",
  namespace: "dashi.screenshot",
};

export type Choice = Outcome;

/** The screen the selection overlay covers: its name for the surface, and where it sits in the compositor's space. */
export interface CaptureScreen {
  output?: string;
  origin: Point;
}

export interface AreaCaptureDeps {
  open: OpenOverlay;
  /** Which screen to cover, decided before the overlay opens so the surface and the origin agree. */
  screen(): Promise<CaptureScreen>;
  /** Hold the screen still first (none: select over the live screen, as a recording does). */
  hold?(): Promise<Hold | null>;
  /** Let go of the hold, taken or not. */
  release?(hold: Hold): void;
  /** The held pixels round a point (global), for the loupe. */
  pixels?(hold: Hold, at: Point): Promise<Pixels | null>;
  /** The area (global points), from the hold when there is one. */
  captureArea(area: Area, hold: Hold | null): Promise<unknown>;
  /** The front window, live: Space with nothing held. */
  captureWindow(): Promise<unknown>;
  /** A held window, whole, with or without its shadow. */
  captureHeldWindow?(window: number, shadow: boolean, hold: Hold): Promise<unknown>;
  /** After the overlay's host has exited, the compositor still needs a frame without it. */
  settleMs?: number;
}

/** The compositor needs about a frame to stop drawing a surface whose client exited. */
const SETTLE_MS = 60;

export interface AreaCapture {
  /** Starts a selection; a second ⇧❖4 while one is open (or being captured) does nothing. */
  (): void;
  /** Takes the overlay down and captures nothing (the screen locked, or the shell is ending). */
  close(): void;
}

export function areaCapture(deps: AreaCaptureDeps): AreaCapture {
  let busy = false;
  const selection: { overlay: { close(): void } | null; cancelled: boolean } = { overlay: null, cancelled: false };
  const start = (): void => {
    if (busy) return;
    busy = true;
    selection.cancelled = false;
    void select(deps, selection)
      .catch((error) => console.error("dashi-shell: screenshot failed:", error))
      .finally(() => {
        busy = false;
        selection.overlay = null;
      });
  };
  return Object.assign(start, {
    close() {
      selection.cancelled = true;
      selection.overlay?.close();
    },
  });
}

async function select(deps: AreaCaptureDeps, selection: { overlay: { close(): void } | null; cancelled: boolean }): Promise<void> {
  // Held before the screen is looked up and the overlay opens, so neither is in the still.
  const hold = (await deps.hold?.()) ?? null;
  try {
    const screen = await deps.screen();
    // Cancelled while the screen was being looked up: no overlay at all.
    if (selection.cancelled) return;
    let choice: Choice = { kind: "cancel" };
    let closed: () => void = () => {};
    const done = new Promise<void>((resolve) => {
      closed = resolve;
    });
    const read =
      hold && deps.pixels ? (at: Point) => deps.pixels?.(hold, { x: at.x + screen.origin.x, y: at.y + screen.origin.y }) ?? Promise.resolve(null) : null;
    const overlay = deps.open(
      {
        title: "Screenshot",
        width: 1,
        height: 1,
        // The screen is named, so the surface and the origin below cannot disagree.
        surface: { ...SURFACE, ...(screen.output === undefined ? {} : { output: screen.output }) },
      },
      <Selector
        windows={(hold?.windows ?? []).map((window) => ({ id: window.id, frame: toLocal(window.frame, screen.origin) }))}
        held={hold !== null}
        read={read}
        onDone={(chosen) => {
          choice = chosen;
          overlay.close();
        }}
      />,
      () => closed(),
    );
    selection.overlay = overlay;
    await done;
    if (selection.cancelled) choice = { kind: "cancel" };
    // Taken from the still, the overlay was never in it; from the live
    // screen, it must be gone first: wait for its host to exit, then a frame.
    await overlay.exited;
    if (!hold) await new Promise((resolve) => setTimeout(resolve, deps.settleMs ?? SETTLE_MS));
    await act(choice, screen.origin, hold, deps);
  } finally {
    if (hold) deps.release?.(hold);
  }
}

async function act(choice: Choice, origin: Point, hold: Hold | null, deps: AreaCaptureDeps): Promise<void> {
  switch (choice.kind) {
    case "cancel":
      return;
    case "front":
      await deps.captureWindow();
      return;
    case "window":
      if (hold) await deps.captureHeldWindow?.(choice.window, choice.shadow, hold);
      return;
    case "area":
      await deps.captureArea({ ...choice.area, x: choice.area.x + origin.x, y: choice.area.y + origin.y }, hold);
  }
}

/**
 * The screen to select on from the IPC `outputs` answer: the one holding
 * `near` (a window's frame) if given, else the named `prefer` one, else the
 * first. Nothing usable gives no screen: the compositor places the surface
 * and the origin is (0, 0).
 */
export function chooseCaptureScreen(outputs: readonly Output[], options: { near?: Area | null; prefer?: string | null } = {}): CaptureScreen {
  const screens = outputs.flatMap((each): Array<{ name: string; frame: Area }> => (each.frame ? [{ name: each.name, frame: each.frame }] : []));
  const near = options.near;
  const holding =
    near &&
    screens.find(({ frame }) => {
      const cx = near.x + near.width / 2;
      const cy = near.y + near.height / 2;
      return cx >= frame.x && cx < frame.x + frame.width && cy >= frame.y && cy < frame.y + frame.height;
    });
  const chosen = holding || screens.find(({ name }) => name === options.prefer) || screens[0];
  return chosen ? { output: chosen.name, origin: { x: chosen.frame.x, y: chosen.frame.y } } : { origin: { x: 0, y: 0 } };
}

/** The screen a capture goes on: the one holding `near` (the pointer, or a window's frame), else the main display. */
export function captureScreenNear(outputs: readonly Output[], near: Area | null): CaptureScreen {
  const main = outputs.find((each) => each.primary && each.frame)?.name ?? choosePrimary(screensOf(outputs).map((screen) => screen.name));
  return chooseCaptureScreen(outputs, { near, prefer: main });
}
