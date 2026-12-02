/**
 * Keep Awake with its sources (boot/keep-awake.ts gives them): logind's locks,
 * the desktop's holds, the lid, the screens, the battery, the processor's
 * heat, the settings, the agents' runs and Helium's downloads. Each source
 * that changes makes the controller look again; the downloads are asked for
 * while something waits for one (lib/downloads.ts).
 */

import type { LidSource } from "../display-config/index.ts";
import type { InhibitStore } from "../inhibit/index.ts";
import type { TakeLock } from "../shared/logind/index.ts";
import { KeepAwake } from "./controller.ts";
import { DownloadWatch } from "./lib/downloads.ts";
import { devPanels, hasMonitor } from "./lib/monitors.ts";
import { type Heat, readHeat } from "./lib/thermal.ts";
import { keepAwakeSettings } from "./settings.ts";
import type { KeepAwakeSection, RunRef } from "./types.ts";

/** A store Keep Awake follows: read now, and told when it changes. */
export interface Followed<T> {
  get(): T;
  subscribe(listener: () => void): () => void;
}

/** The agents' runs (agents/presence.ts and the launcher's runs), as Keep Awake waits for them. */
export interface RunSource {
  /** In sight now: what "Until … finishes" offers. */
  runs(): readonly RunRef[];
  /** Whether a run waited for is still going (an agent still connected, a launcher run still working). */
  running(id: string): boolean;
  subscribe(listener: () => void): () => void;
}

export interface KeepAwakeWiring {
  /** logind's locks; null where power stays off (a development window holds nothing on the host). */
  takeLock: TakeLock | null;
  holds: InhibitStore;
  lid: LidSource | null;
  /** The screens, and when they change; null without a compositor. */
  outputs: { list(): Promise<readonly { name: string; enabled: boolean }[]>; onChange(listener: () => void): () => void } | null;
  battery: Followed<{ percent: number; state: string } | null>;
  settings: Followed<KeepAwakeSection | undefined> & { saveLid(on: boolean): void };
  lock(): void;
  dark(dark: boolean): void;
  sleep(): void;
  say(line: string): void;
  runs: RunSource;
  /** Dashi's Helium extension's download records; null without it. */
  downloads(): Promise<unknown>;
  heat?: () => Heat | null;
}

export interface KeepAwakeRuntime {
  keepAwake: KeepAwake;
  /** Ask for the downloads again (the menu or the page opened). */
  refreshDownloads(): void;
  close(): void;
}

const noLocks: TakeLock = async () => {
  throw new Error("power stays off in this session, so nothing is held");
};

export function startKeepAwake(wiring: KeepAwakeWiring): KeepAwakeRuntime {
  let monitor = false;
  let controller: KeepAwake | null = null;
  const changed = (): void => controller?.changed();
  const downloads = new DownloadWatch(wiring.downloads, changed);
  const keepAwake = new KeepAwake({
    takeLock: wiring.takeLock ?? noLocks,
    holds: wiring.holds,
    lid: wiring.lid,
    monitor: () => monitor,
    battery: () => {
      const battery = wiring.battery.get();
      return battery ? { percent: battery.percent, discharging: battery.state === "discharging" } : null;
    },
    heat: wiring.heat ?? (() => readHeat()),
    settings: () => keepAwakeSettings(wiring.settings.get()),
    saveLid: (on) => wiring.settings.saveLid(on),
    lock: () => wiring.lock(),
    dark: (dark) => wiring.dark(dark),
    sleep: () => wiring.sleep(),
    say: (line) => wiring.say(line),
    runs: () => wiring.runs.runs(),
    running: (id) => wiring.runs.running(id),
    downloads: () => downloads.now,
  });
  controller = keepAwake;
  const panels = devPanels();
  let looking = 0;
  const followOutputs = async (): Promise<void> => {
    const look = ++looking;
    const outputs = await wiring.outputs?.list().catch(() => null);
    // An older answer never lands after a newer one.
    if (look !== looking || !outputs) return;
    monitor = hasMonitor(outputs, panels);
    changed();
  };
  void followOutputs();
  const stops = [
    wiring.battery.subscribe(changed),
    wiring.settings.subscribe(changed),
    wiring.runs.subscribe(changed),
    wiring.outputs?.onChange(() => void followOutputs()) ?? (() => {}),
    keepAwake.subscribe(() => downloads.follow(keepAwake.getSnapshot().until?.kind === "downloads")),
  ];
  return {
    keepAwake,
    refreshDownloads: () => void downloads.refresh(),
    close() {
      for (const stop of stops) stop();
      downloads.close();
      keepAwake.close();
    },
  };
}
