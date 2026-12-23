import type { ReactElement } from "react";
import { openOverlay } from "../../overlay.tsx";
import { type LayerCompositor, prepareAfter, type ResidentOptions, residentLayer } from "../../resident/index.ts";
import type { MenuController } from "../controller.ts";
import { POPOVER_NAMESPACE } from "../floor.ts";
import { popoverSurface } from "./popover.tsx";
import { BarDropdown } from "./view.tsx";

/** Stagger this behind the Dock and the launcher so all three don't set up their GPU resources together. */
const PREPARE_AFTER_MS = 8000;

const menuWindow = (output?: string) => ({ title: "Menu", width: 1, height: 1, surface: popoverSurface(output) });

/** One renderer for the bar's popovers and the Dock's menus. Each opening gets a fresh React tree. */
export function menuSurface(
  compositor: LayerCompositor | null,
  firstBar: () => ReturnType<MenuController["barOn"]>,
  options?: Pick<ResidentOptions, "spawn" | "supports">,
) {
  const resident = compositor && residentLayer(compositor, POPOVER_NAMESPACE, options);
  const cancel =
    compositor &&
    resident &&
    prepareAfter(PREPARE_AFTER_MS, compositor, resident, async () => {
      const bar = firstBar();
      if (!bar) return null;
      // Exercise glass and text without opening any menu or connecting to an app.
      const element = <BarDropdown x={0} entries={[{ kind: "item", label: "Menu", action: null }]} onChoose={() => {}} onClose={() => {}} />;
      return { window: menuWindow(bar.output), element };
    });
  return {
    open(element: ReactElement, onClosed: () => void, output?: string) {
      const window = menuWindow(output);
      return resident?.open(window, element, onClosed) ?? openOverlay(window, element, onClosed);
    },
    stop() {
      cancel?.();
      resident?.stop();
    },
  };
}
