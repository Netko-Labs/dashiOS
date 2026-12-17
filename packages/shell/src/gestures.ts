/**
 * The desktop's touchpad gestures, macOS-style: three fingers or more up
 * opens Mission Control, down closes it, and sideways moves to the next
 * Space, the windows following the fingers (spaces/swipe.ts). Four and five
 * fingers do exactly what three do (D1453). The shell claims those swipes
 * from dashi-comp (IPC `gestures {swipe: [3, 4, 5]}`), so apps never see
 * them; every other gesture (two-finger scrolling, pinching) still goes to
 * the app under the pointer. A Logitech mouse's gesture button drives the
 * same swipe (`swipeDriver`, mouse/).
 */

import type { Compositor, CompositorEvent } from "./compositor/index.ts";
import { rowOn, rowState, type SpaceRow, type SpacesState, type SwipeStep, SwipeTracker } from "./spaces/index.ts";

export interface GestureActions {
  /** Mission Control: open it (up) or close it (down). */
  overview(open: boolean): void;
  /** Spaces (spaces/lib/controller.ts): a sideways swipe holds the switch where the fingers are, then lets it finish or go back. */
  spaces?: {
    getSnapshot(): SpacesState;
    /** The row of the screen the pointer is on (each screen's own Desktops, D1640); a swipe goes within it. */
    rowOn?(): Promise<SpaceRow>;
    hold(target: number, progress: number): void;
    release(space: number): Promise<void>;
  };
}

/** The finger counts whose swipes are the desktop's: three, four and five (D1453). */
export const SWIPE_FINGERS: readonly number[] = [3, 4, 5];

/** A swipe as the desktop reads it, from any hand: the touchpad's fingers, or the mouse's gesture button (mouse/). */
export interface SwipeDriver {
  /** A swipe began: it goes within the row of the screen the pointer is on. */
  begin(): void;
  /** It moved, in logical pixels. */
  update(dx: number, dy: number): void;
  /** It ended; true when it had gone far enough to have a direction. */
  end(cancelled: boolean): boolean;
}

/** One swipe at a time, carried out with `actions`: the trackpad's and the mouse's, the same. */
export function swipeDriver(actions: GestureActions): SwipeDriver {
  const tracker = new SwipeTracker();
  // The row the swipe goes within: the last known one at once, the pointer's screen's as soon as it is read.
  let row: SpaceRow = { screen: null, spaces: [0], current: 0 };
  let swipe = 0;
  const space = (local: number): number => row.spaces[local] ?? local;
  const carryOut = (step: SwipeStep): void => {
    const spaces = actions.spaces;
    switch (step.kind) {
      case "overview":
        actions.overview(step.open);
        break;
      case "space-hold":
        spaces?.hold(space(step.target), step.progress);
        break;
      case "space-finish":
        void spaces?.release(space(step.target));
        break;
      case "space-back":
        void spaces?.release(space(step.origin));
        break;
    }
  };
  return {
    begin: () => {
      const spaces = actions.spaces;
      const mine = ++swipe;
      row = spaces ? rowOn(spaces.getSnapshot(), undefined) : row;
      tracker.begin(rowState(row));
      void spaces?.rowOn?.().then((found) => {
        if (mine === swipe && tracker.rebase(rowState(found))) row = found;
      });
    },
    update: (dx, dy) => carryOut(tracker.update(dx, dy)),
    end: (cancelled) => {
      const moved = tracker.decided;
      carryOut(tracker.end(cancelled));
      return moved;
    },
  };
}

/** Claims swipes of three fingers or more and carries them out; returns a stop function. */
export function startGestures(compositor: Pick<Compositor, "gestures" | "on">, actions: GestureActions): () => void {
  compositor.gestures({ swipe: [...SWIPE_FINGERS] }).catch((error) => console.error("dashi-shell: touchpad gestures are off:", error));
  const driver = swipeDriver(actions);
  const stop = compositor.on((event: CompositorEvent) => {
    if (event.event !== "gesture") return;
    if (event.phase === "begin") driver.begin();
    else if (event.phase === "update") driver.update(event.dx, event.dy);
    else driver.end(event.cancelled);
  });
  return () => {
    stop();
    compositor.gestures({ swipe: [] }).catch(() => {});
  };
}
