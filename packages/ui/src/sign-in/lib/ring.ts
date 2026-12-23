/**
 * One focus ring on the login screen (KB-2, LK-13): the field wears it for as long as nothing else does, since what is
 * typed goes there. Every other control says when the ring is its own; on the lock nobody asks, and nothing is told.
 */

import type { FocusChangeInfo } from "@mirinjs/metal";
import { createContext, useCallback, useContext, useEffect, useState } from "react";

type RingHeard = (id: string, hasRing: boolean) => void;

export const RingContext = createContext<RingHeard | null>(null);

/** For a focusable view's props: tells the `RingContext` around it while `id` shows the ring. */
export function useRingReport(id: string): { onFocusChange?: (event: FocusChangeInfo) => void } {
  const heard = useContext(RingContext);
  // A view that goes away with the ring is never told it lost it.
  useEffect(() => () => heard?.(id, false), [heard, id]);
  return heard ? { onFocusChange: ({ visible }) => heard(id, visible) } : {};
}

/** Which control shows the ring, if any, and what `RingContext` takes. */
export function useRingHolder(): { holder: string | null; heard: RingHeard } {
  const [holder, setHolder] = useState<string | null>(null);
  const heard = useCallback<RingHeard>((id, hasRing) => setHolder((held) => (hasRing ? id : held === id ? null : held)), []);
  return { holder, heard };
}
