/**
 * Hotaru's cross-fade (design.html IC-5): the running picture fades in over 240 ms as the app starts (ease out) and out
 * over 180 ms (ease in) as it quits or minimizes; it never breathes. Metal has no transitions for an image's opacity, so
 * the value is stepped here, only while it moves; with Reduce Motion it is simply there.
 */

import { CURVE } from "@dashi/ui";
import { useEffect, useRef, useState } from "react";

/** The fade's lengths, in ms. */
export const HOTARU_FADE = { inMs: 240, outMs: 180 } as const;

const FRAME_MS = 16;

/** Reduce Motion, as the shell knows it (boot connects it); an app's icons never light, so they never ask. */
let reduceMotion: () => boolean = () => false;

export function setIconMotion(reduce: () => boolean): void {
  reduceMotion = reduce;
}

/** How lit the running picture is: 0 or 1 at rest, stepped between them when `lit` changes. */
export function useLitFade(lit: boolean): number {
  const target = lit ? 1 : 0;
  const [value, setValue] = useState(target);
  const current = useRef(target);
  useEffect(() => {
    const from = current.current;
    if (from === target) return;
    if (reduceMotion()) {
      current.current = target;
      setValue(target);
      return;
    }
    const ms = target > from ? HOTARU_FADE.inMs : HOTARU_FADE.outMs;
    const curve = target > from ? CURVE.out : CURVE.in;
    const start = Date.now();
    const timer = setInterval(() => {
      const t = Math.min(1, (Date.now() - start) / ms);
      const next = from + (target - from) * curve(t);
      current.current = t >= 1 ? target : next;
      setValue(current.current);
      if (t >= 1) clearInterval(timer);
    }, FRAME_MS);
    return () => clearInterval(timer);
  }, [target]);
  return value;
}
