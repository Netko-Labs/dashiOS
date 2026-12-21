/**
 * The accent the person picked (settings.json `appearance.accent`; Settings ›
 * Appearance): one of Ristretto's ten (@dashios/ui `ACCENT_CHOICES`, CO-10),
 * mauve by default. It goes into Control Center's file
 * (shared/control-center/flags.ts `accent`), so the shell and every app's
 * process repaint from it at once, and the outside apps follow it from there
 * (follow.ts). The wallpaper's colour and the eyedropper left the row with
 * Mochi (D835), so nothing here reads a picture any more.
 */

import { type AccentName, DEFAULT_ACCENT } from "@dashios/ui";
import type { FlagsStore } from "../shared/control-center/index.ts";

export interface AccentSyncDeps {
  flags: Pick<FlagsStore, "getSnapshot" | "set">;
}

/** Applies the setting: the accent into the flags; the default (mauve) is no key. */
export class AccentSync {
  constructor(private readonly deps: AccentSyncDeps) {}

  apply(choice: AccentName | undefined): void {
    this.deps.flags.set({ accent: choice === undefined || choice === DEFAULT_ACCENT ? undefined : choice });
  }
}
