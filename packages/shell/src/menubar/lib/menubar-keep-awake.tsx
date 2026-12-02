/**
 * Keep Awake's item in the status side (keepawake/bar-item.tsx draws it):
 * first among Dashi's own items, after the agents' mark and the programs'
 * items, left of Wi-Fi (Mochi's order, menubar-slots.tsx). A click opens its
 * menu under it (keepawake/panel.tsx). While off it is the first of Dashi's
 * own to go into "…" when the bar is short; while on, the last.
 */

import type { Bounds } from "@mirinjs/metal";
import { useSyncExternalStore } from "react";
import { barLabel, barShown, KeepAwakeGlyphs, type KeepAwakeSnapshot } from "../../keepawake/index.ts";
import type { Popover } from "../../menus/index.ts";
import { GOES } from "./menubar-fit.ts";
import { StatusItem } from "./menubar-items.tsx";
import type { StatusSlot } from "./menubar-status.tsx";

/** What the bar reads of Keep Awake. */
export interface KeepAwakeBar {
  subscribe(listener: () => void): () => void;
  getSnapshot(): KeepAwakeSnapshot;
}

const NEVER = () => () => {};
const NONE = (): KeepAwakeSnapshot | null => null;

export function useKeepAwake(source: KeepAwakeBar | undefined): KeepAwakeSnapshot | null {
  return useSyncExternalStore(source?.subscribe ?? NEVER, source ? source.getSnapshot : NONE);
}

/** Its slot, or none (no Keep Awake, or off and shown only while on). `open` toggles its menu, its right edge at the item's. */
export function keepAwakeSlot(
  snapshot: KeepAwakeSnapshot | null,
  popover: Popover | null,
  now: number,
  open: (right: number) => void,
  accessible: boolean,
): StatusSlot[] {
  if (!snapshot || !barShown(snapshot)) return [];
  const label = barLabel(snapshot, now);
  const press = (bounds: Bounds | null | undefined) => open(bounds ? bounds.x + bounds.width : 0);
  return [
    {
      key: "keep-awake",
      goes: snapshot.on ? GOES.keepAwakeOn : GOES.keepAwakeOff,
      label,
      open: { kind: "panel" as const, run: (bounds) => press(bounds) },
      node: (
        <StatusItem testID="status-keep-awake" onPress={press} open={popover?.kind === "keep-awake"} {...(accessible ? { label } : {})}>
          <KeepAwakeGlyphs snapshot={snapshot} />
        </StatusItem>
      ),
    },
  ];
}
