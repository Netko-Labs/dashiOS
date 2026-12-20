/**
 * The screens (main.tsx, television/main.tsx): what each runs, its scale, and where it sits, restored as monitors come
 * and go (display-config/).
 */

import type { Compositor } from "../compositor/index.ts";
import {
  type AskToKeep,
  DisplayManager,
  DisplayStore,
  keepSheet,
  type LidSource,
  type ScaleFor,
  ScreenScales,
  scaleForMonitor,
  watchLid,
} from "../display-config/index.ts";
import { type SavedScale, startDisplays } from "../displays.ts";
import { openOverlay } from "../overlay.tsx";
import type { SettingsStore } from "../settings-app/index.ts";
import type { Services } from "./services.ts";

export interface ScreenParts {
  displays: DisplayManager | null;
  /** The scale chosen for each monitor, by its identity (display-config/scale.ts). */
  scales: ScreenScales;
  /**
   * The laptop's lid as logind (or `DASHI_LID`) says; null without one to watch (display-config/lid.ts). Opening it
   * reaches to sign in on the lock (LK-4); Keep Awake follows it with its lid option (keepawake/).
   */
  lid: LidSource | null;
}

interface ScreensNeeds {
  compositor: Compositor | null;
  settingsStore: SettingsStore;
  services: Services;
  /** The screen the sheet that asks about a new resolution is on; none said: the compositor's choice. */
  mainBar?: () => string | undefined;
  /** The scale a monitor gets: the one chosen for it, else by its density. */
  scaleFor?: (saved: SavedScale) => ScaleFor;
  /** How a new resolution is asked about; none said: the desktop's sheet. */
  ask?: AskToKeep;
}

/** The screens' scale and arrangement. */
export async function startScreens({
  compositor,
  settingsStore,
  services,
  mainBar = () => undefined,
  scaleFor = scaleForMonitor,
  ask,
}: ScreensNeeds): Promise<ScreenParts> {
  // displays.json: the arrangement per set of monitors and the scale per monitor (display-config/saved.ts).
  // Without a compositor (a test, a run outside a session) nothing is read or written.
  const displayStore = new DisplayStore(compositor ? {} : { path: null });
  const scales = new ScreenScales(displayStore, settingsStore);
  const stopDisplays = compositor ? startDisplays(compositor, (name) => settingsStore.displayVrr(name)) : () => {};
  services.add("displays", stopDisplays);
  // Where each screen sits, what it runs, and which is the main display: saved per set of connected
  // monitors and restored when they are plugged in; the lid shut with a monitor attached turns the
  // built-in panel off (display-config/). Resolution and rotation changes are asked about, and go
  // back by themselves (the sheet is on the main display).
  const displayLid = compositor ? await watchLid() : null;
  const displays = compositor
    ? new DisplayManager({
        compositor,
        store: displayStore,
        scales,
        scaleFor: scaleFor(scales.of),
        lid: displayLid,
        ask: ask ?? keepSheet(openOverlay, mainBar),
      })
    : null;
  const stopArrangements = displays?.start() ?? (() => {});
  services.add("display arrangement", () => {
    stopArrangements();
    displayLid?.close();
  });
  return { displays, scales, lid: displayLid };
}
