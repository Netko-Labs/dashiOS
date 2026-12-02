/**
 * The moment the bar, the menu, the page and the tile count down from: now,
 * drawn again each time what is left crosses a whole minute, so every surface
 * says the same "1 h 24 min" at the same moment and changes the instant the
 * minute does (each surface's own minute clock would be off by up to one).
 */

import { useEffect, useState } from "react";
import type { KeepAwakeUntil } from "./types.ts";

/** Drawn this long after the minute turns, so the time left has crossed it. */
const PAST_THE_MINUTE_MS = 50;

/** Now (ms since the epoch), drawn again when what is left crosses a minute; for a Keep Awake with no time, as drawn. */
export function useCountdownNow(until: KeepAwakeUntil | null): number {
  const at = until?.kind === "time" ? until.at : null;
  const [, drawAgain] = useState(0);
  const now = Date.now();
  useEffect(() => {
    if (at === null) return;
    const left = at - Date.now();
    if (left <= 0) return;
    const timer = setTimeout(() => drawAgain((turn) => turn + 1), (left % 60_000) + PAST_THE_MINUTE_MS);
    return () => clearTimeout(timer);
  });
  return now;
}
