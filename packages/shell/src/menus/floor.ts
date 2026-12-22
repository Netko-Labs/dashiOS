/**
 * What the popover's surface names to the glass floor as what it shows changes (design.html GL-5; decisions.md D799,
 * D1003): Control Center's words sit on its tiles' fill, which lightens their ground by night, so it names the sub
 * on a fill (and the accent's ink there while Keep Awake's page shows Allow Sleep); a menu with a row that destroys
 * names red's words; the widget area its widgets' colours as marks (their glyphs, bars and large figures, 3:1). The
 * rest name nothing: their words are the text and the sub on the glass, the plain floor. Pure but for the reading of
 * the widgets placed, which `namePopoverFloor` does.
 */

import { type AccentName, DEFAULT_ACCENT, type FloorNeed, type RistrettoName } from "@dashios/ui";
import { controlFlags } from "../shared/control-center/index.ts";
import { widgetHub, widgetInfo } from "../widgets/index.ts";
import { buildMenu } from "./model.ts";
import type { MenuEntry, MenuState } from "./types.ts";

/** The surface the popovers share (overlay.tsx's namespace for it). */
export const POPOVER_NAMESPACE = "dashi.popover";

const RED: FloorNeed = { colour: "red", as: "words" };
const SUB_ON_TILES: FloorNeed = { colour: "sub", as: "words", onFill: true };

const destroys = (entries: readonly MenuEntry<unknown>[]): boolean => entries.some((entry) => entry.kind === "item" && entry.destructive === true);

/** The colours the popover shows on its glass now, `accent` the person's, `area` the colours of the widgets placed. */
export function popoverNeeds(state: MenuState, accent: AccentName, area: readonly RistrettoName[] = []): FloorNeed[] {
  const popover = state.popover;
  if (!popover) return [];
  switch (popover.kind) {
    case "control-center":
      return popover.page === "keepawake" ? [SUB_ON_TILES, { colour: accent, as: "words", onFill: true }] : [SUB_ON_TILES];
    case "menu":
      return state.context && destroys(buildMenu(popover.id, state.context)) ? [RED] : [];
    case "dock-menu":
    case "status-menu":
      return destroys(popover.entries) ? [RED] : [];
    case "notification-center":
      return area.map((colour) => ({ colour, as: "mark" }));
    default:
      return [];
  }
}

/** Names the popover's colours to the glass (`glass-style.ts`'s `GlassSync`) whenever what it shows changes; returns the way to stop. */
export function namePopoverFloor(
  popovers: { subscribe(listener: () => void): () => void; getSnapshot(): MenuState },
  glass: { name(namespace: string, needs: readonly FloorNeed[]): void } | null,
): () => void {
  const accent = (): AccentName => controlFlags().getSnapshot().accent ?? DEFAULT_ACCENT;
  const area = (): RistrettoName[] => [...new Set((widgetHub()?.store.getSnapshot() ?? []).flatMap((placed) => widgetInfo(placed.kind)?.colour ?? []))];
  return popovers.subscribe(() => glass?.name(POPOVER_NAMESPACE, popoverNeeds(popovers.getSnapshot(), accent(), area())));
}
