/**
 * Putting the authentication sheet on screen: one at a time, centered, on an
 * overlay surface that holds the keyboard until it is answered (the same kind
 * as the Wi-Fi password and power sheets). What it looks like may be the host's (a TV's covers the screen).
 */

import type { OpenOverlay, OverlayHandle } from "../../overlay.tsx";
import type { SheetActions, SheetStore } from "../model.ts";
import type { DrawSheet } from "../types.ts";
import type { Presenter } from "./controller.ts";
import { PolkitSheet, sheetSize } from "./sheet.tsx";

const desktopSheet: DrawSheet = (store, actions) => ({
  options: {
    title: "Authentication required",
    ...sheetSize(store.getSnapshot()),
    surface: { layer: "overlay", keyboard: "exclusive", namespace: "dashi.polkit" },
  },
  element: <PolkitSheet store={store} actions={actions} />,
});

export class PolkitPrompt implements Presenter {
  private current: OverlayHandle | null = null;

  constructor(
    private readonly open: OpenOverlay,
    private readonly draw: DrawSheet = desktopSheet,
  ) {}

  show(store: SheetStore, actions: SheetActions): void {
    this.hide();
    const { options, element } = this.draw(store, actions);
    const handle = this.open(options, element, () => {
      // The surface went away on its own (its host died): that is a cancel.
      if (this.current !== handle) return;
      this.current = null;
      actions.cancel();
    });
    this.current = handle;
  }

  hide(): void {
    const current = this.current;
    this.current = null;
    current?.close();
  }
}
