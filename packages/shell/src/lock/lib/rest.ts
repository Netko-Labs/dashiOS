/**
 * When the lock screen rests into Glance (lib/glance.tsx): after a while
 * with nothing typed or pressed, and back at once on any key or press. The
 * clock is passed in, so the rule is tested without waiting.
 */

import { useEffect, useState } from "react";

/** How long the lock screen waits, untouched, before it rests. */
export const GLANCE_AFTER_MS = 30_000;

/** Whether it rests now; `touched` changes on every key and press, and when the lock goes back to rest. */
export function useResting(touched: number | string, after: number = GLANCE_AFTER_MS): [boolean, () => void] {
  const [resting, setResting] = useState(false);
  const [woken, setWoken] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `touched` and `woken` restart the wait
  useEffect(() => {
    setResting(false);
    const timer = setTimeout(() => setResting(true), after);
    return () => clearTimeout(timer);
  }, [touched, woken, after]);
  return [resting, () => setWoken((n) => n + 1)];
}
