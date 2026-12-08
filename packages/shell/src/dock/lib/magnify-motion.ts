/**
 * Magnification's motion (DK-6, D1416): each icon's scale eases to its target (magnify.ts) over `MAGNIFY_MS`, stepped
 * at 60 Hz only while it moves. A new target starts from where every icon is drawn now, so a move along the row is one
 * continuous motion, never a jump back to rest. Metal has no transitions for a view's size, so the value is stepped
 * here. Magnification is off under Reduce Motion (view.tsx), so nothing moves then.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { easedScales, lookOf, MAGNIFY_MS, type Magnified, targetScales } from "./magnify.ts";

const FRAME_MS = 16;

const same = (a: readonly number[], b: readonly number[]): boolean => a.length === b.length && a.every((value, index) => value === b[index]);

/** Each of `count` icons' look, eased toward magnification round `at` (null: none). */
export function useMagnifyMotion(count: number, at: number | null, ms: number = MAGNIFY_MS): (index: number) => Magnified {
  const target = useMemo(() => targetScales(count, at), [count, at]);
  const [shown, setShown] = useState<readonly number[]>(target);
  const current = useRef<readonly number[]>(target);
  useEffect(() => {
    const from = current.current;
    if (same(from, target)) return;
    // The first step is drawn at once, a frame in: the motion starts with the pointer, not a frame after it.
    const start = Date.now() - FRAME_MS;
    const step = (): boolean => {
      const t = (Date.now() - start) / ms;
      current.current = easedScales(from, target, t);
      setShown(current.current);
      return t >= 1;
    };
    if (step()) return;
    const timer = setInterval(() => {
      if (step()) clearInterval(timer);
    }, FRAME_MS);
    return () => clearInterval(timer);
  }, [target, ms]);
  return (index) => lookOf(shown[index] ?? 1);
}
