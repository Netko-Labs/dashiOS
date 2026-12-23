import { type NativeHostOptions, render, View } from "@mirinjs/metal";
import type { ReactElement } from "react";
import { type LayerCompositor, type ResidentHost, type ResidentOptions, residentLayer } from "../../resident/index.ts";
import { firstFrame, sayFirstFrame, spawnShellHost } from "../../shared/metal/index.ts";
import type { DockSettings } from "../settings.ts";
import type { passingRightClicks } from "./beneath.ts";
import type { DockHandle } from "./surface.ts";

/** The Dock's layer-shell namespace, which `input-region` names it by. */
export const DOCK_NAMESPACE = "dashi.dock";

type Beneath = ReturnType<typeof passingRightClicks>;

/** Opens `element` on a new host. Only an unexpected exit calls `onClosed`. */
function openOnce(hostOptions: NativeHostOptions, element: ReactElement, onClosed: () => void, beneath?: Beneath): DockHandle {
  const host = spawnShellHost({ appId: "dev.dashi.shell", ...hostOptions });
  sayFirstFrame(host, "Dock");
  const root = render(element, host);
  const stopBeneath = beneath?.(host);
  let up = true;
  const end = () => {
    up = false;
    stopBeneath?.();
    root.unmount();
  };
  host.onClose(() => {
    if (!up) return;
    end();
    onClosed();
  });
  return {
    close() {
      if (!up) return;
      end();
      host.close();
    },
  };
}

/** A Dock that goes away and comes back can use the same renderer. A fixed one already keeps its window. */
export function dockRenderer(compositor: LayerCompositor | null, options?: Pick<ResidentOptions, "spawn" | "supports">) {
  let resident: ResidentHost | null = null;
  const stop = () => {
    resident?.stop();
    resident = null;
  };
  return {
    follow(settings: DockSettings) {
      if (!compositor || !settings.visible || !settings.autohide) return stop();
      resident ??= residentLayer(compositor, DOCK_NAMESPACE, { ...options, onFrame: () => firstFrame("Dock") });
    },
    /** Start the first native window during the rest at the screen edge. */
    prepare(window: NativeHostOptions) {
      resident?.prepare(window, <View />);
    },
    open(window: NativeHostOptions, element: ReactElement, onClosed: () => void, beneath?: Beneath): DockHandle {
      const surface = window.surface;
      if (resident && surface && "exclusiveZone" in surface && surface.exclusiveZone === 0) {
        // DockSurface hears about a host death only, never an intentional hide.
        let up = true;
        let stopBeneath: (() => void) | undefined;
        const handle = resident.open(window, element, () => {
          stopBeneath?.();
          if (up) onClosed();
        });
        if (handle) {
          stopBeneath = beneath?.(resident);
          return {
            close() {
              up = false;
              handle.close();
            },
          };
        }
      }
      return openOnce(window, element, onClosed, beneath);
    },
    stop,
  };
}
