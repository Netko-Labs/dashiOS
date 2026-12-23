/**
 * A drawn value that eases to its new target (ease-out cubic), stepped here since Metal eases offsets and opacity but
 * not a size. Turned midway it starts from where it is drawn. Nothing ticks once it arrives.
 */

import { useEffect, useRef, useState } from "react";
import { CURVE, LOCK_SCREEN } from "../../theme/index.ts";

export interface Glide<T> {
  target: T;
  /** Names the target: it glides when this changes. */
  id: string;
  between: (from: T, to: T, t: number) => T;
  ms: number;
  /** Reduce Motion: there at once. */
  still: boolean;
}

export function useGlide<T>({ target, id, between, ms, still }: Glide<T>): T {
  const [drawn, setDrawn] = useState(target);
  const live = useRef(target);
  const settled = useRef(id);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `id` stands for the target, made anew each render
  useEffect(() => {
    const put = (value: T): void => {
      live.current = value;
      setDrawn(value);
    };
    if (settled.current === id) return;
    settled.current = id;
    if (still) return put(target);
    const from = live.current;
    const start = Date.now();
    const timer = setInterval(() => {
      const t = Math.min(1, (Date.now() - start) / ms);
      put(between(from, target, CURVE.out(t)));
      if (t === 1) clearInterval(timer);
    }, LOCK_SCREEN.motion.frameMs);
    return () => clearInterval(timer);
  }, [id, still]);
  return drawn;
}
