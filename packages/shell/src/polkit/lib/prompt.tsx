/**
 * Putting the authentication sheet on screen: one at a time, centered, on an
 * overlay surface that holds the keyboard until it is answered (the same kind
 * as the Wi-Fi password and power sheets). On a TV the surface is the whole screen, for the keys a remote types with.
 */

import type { OpenOverlay, OverlayHandle } from "../../overlay.tsx";
import type { RemoteScreen } from "../types.ts";
import type { Presenter } from "./controller.ts";
import type { SheetActions, SheetStore } from "./model.ts";
import { PolkitSheet, sheetSize } from "./sheet.tsx";

export class PolkitPrompt implements Presenter {
  private current: OverlayHandle | null = null;

  constructor(
    private readonly open: OpenOverlay,
    private readonly remote: (() => RemoteScreen | null) | null = null,
  ) {}

  show(store: SheetStore, actions: SheetActions): void {
    this.hide();
    const screen = this.remote?.() ?? null;
    const surface = { layer: "overlay", keyboard: "exclusive", namespace: "dashi.polkit" } as const;
    const handle = this.open(
      {
        title: "Authentication required",
        ...(screen
          ? {
              width: screen.width,
              height: screen.height,
              surface: { ...surface, anchor: ["top", "bottom", "left", "right"], exclusiveZone: -1, output: screen.name },
            }
          : { ...sheetSize(store.getSnapshot()), surface }),
      },
      <PolkitSheet store={store} actions={actions} {...(screen ? { remote: screen } : {})} />,
      () => {
        // The surface went away on its own (its host died): that is a cancel.
        if (this.current !== handle) return;
        this.current = null;
        actions.cancel();
      },
    );
    this.current = handle;
  }

  hide(): void {
    const current = this.current;
    this.current = null;
    current?.close();
  }
}
