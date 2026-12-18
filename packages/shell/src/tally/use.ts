/** The tally as React reads it: the view, repainting when the holder or the house lights change. */

import { useSyncExternalStore } from "react";
import { systemTally, type TallyStore } from "./store.ts";
import type { TallyView } from "./types.ts";

export function useTally(store: TallyStore = systemTally()): TallyView {
  return useSyncExternalStore(
    (listener) => store.subscribe(listener),
    () => store.get(),
  );
}
