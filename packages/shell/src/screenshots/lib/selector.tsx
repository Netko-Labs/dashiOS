/**
 * ⇧❖4's selection (board 1), over the held screen when there is one: drag
 * out an area, with the loupe at the corner being dragged; let go and it
 * stays, with handles to resize it and its inside to move it; Return or a
 * double-click inside takes it, Esc cancels. Space turns to window mode
 * (board 3e): the window under the pointer is picked, whole even where it is
 * covered, and a click or Return takes it, ⌥ without its shadow. The rules
 * are select-state.ts's; this draws them.
 */

import { CAPTURE_AREA, HIT_AREA, KeySink } from "@dashios/ui";
import { type Bounds, View } from "@mirinjs/metal";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Area, Point } from "./geometry.ts";
import { Loupe, loupePlace, type Pixels, usePixels } from "./loupe.tsx";
import { type Context, initialState, keyStep, type Outcome, pickedWindow, pointerStep, type SelectState, shownArea } from "./select-state.ts";
import { HeldWords, PickedWindow, Selection, Wash } from "./selection-parts.tsx";

/** How long "Screen held" shows before it fades. */
const HELD_CHIP_MS = 1600;

export interface SelectorProps {
  /** The held windows on this screen, top first, in the overlay's points; none without a hold. */
  windows: ReadonlyArray<{ id: number; frame: Area }>;
  /** The screen is held: say so once, and show the loupe. */
  held: boolean;
  /** The held pixels round a point of the overlay; null without a hold. */
  read: ((at: Point) => Promise<Pixels | null>) | null;
  onDone: (outcome: Outcome) => void;
}

const keysFor = (state: SelectState, hasWindows: boolean): string => {
  const space = hasWindows ? "Space: a window · " : "Space: the front window · ";
  if (state.phase.kind === "set") return "Return: take · Esc: cancel";
  return `${space}Esc: cancel`;
};

export function Selector({ windows, held, read, onDone }: SelectorProps) {
  const [state, setState] = useState<SelectState>(initialState);
  const [chip, setChip] = useState(held);
  const bounds = useRef<Area>({ x: 0, y: 0, width: Number.MAX_SAFE_INTEGER, height: Number.MAX_SAFE_INTEGER });
  const done = useRef(false);
  useEffect(() => {
    if (!held) return;
    const timer = setTimeout(() => setChip(false), HELD_CHIP_MS);
    return () => clearTimeout(timer);
  }, [held]);

  const context = (): Context => ({ bounds: bounds.current, windows, now: Date.now() });
  const apply = (step: { state: SelectState; outcome: Outcome | null }): void => {
    if (done.current) return;
    setState(step.state);
    if (step.outcome) {
      done.current = true;
      onDone(step.outcome);
    }
  };

  const area = shownArea(state);
  const picked = pickedWindow(state, context());
  // The loupe follows the corner being made: the pointer, before the area is set and while a handle is dragged.
  const phase = state.phase;
  const aiming = state.mode === "area" && (phase.kind === "idle" || phase.kind === "drawing" || (phase.kind === "adjusting" && phase.grab !== "inside"));
  const px = state.pointer?.x;
  const py = state.pointer?.y;
  const loupeAt = useMemo(() => (held && aiming && px !== undefined && py !== undefined ? { x: px, y: py } : null), [held, aiming, px, py]);
  const pixels = usePixels(loupeAt, read);
  const shadowWords = state.alt ? "⌥: with its shadow" : "⌥: without its shadow";

  return (
    <View
      style={{ flex: 1, backgroundColor: HIT_AREA }}
      pointerHover
      onPointer={(event) => {
        if (event.bounds) bounds.current = toArea(event.bounds);
        apply(pointerStep(state, { phase: event.phase, x: event.x, y: event.y, alt: event.modifiers?.alt }, context()));
      }}
    >
      <KeySink
        testID="screenshot-area-keys"
        onKey={(key) => {
          if (key.kind === "text" && key.text === " ") apply(keyStep(state, "space", context()));
          else if (key.kind === "enter") apply(keyStep(state, "enter", context()));
          else if (key.kind === "escape") apply(keyStep(state, "escape", context()));
        }}
      />
      {state.mode === "window" ? (
        picked ? (
          <PickedWindow frame={picked.frame} ring={CAPTURE_AREA.edge} words={`Click: take this window · ${shadowWords} · Space: an area`} />
        ) : (
          <Wash area={null} />
        )
      ) : area ? (
        <Selection area={area} handles={phase.kind === "set" || phase.kind === "adjusting"} keys={keysFor(state, windows.length > 0)} />
      ) : null}
      {loupeAt ? <Loupe at={loupeAt} place={loupePlace(loupeAt, bounds.current.width, bounds.current.height)} pixels={pixels} /> : null}
      {chip ? <HeldWords /> : null}
    </View>
  );
}

const toArea = (bounds: Bounds): Area => ({ x: 0, y: 0, width: bounds.width, height: bounds.height });
