/**
 * Keep Awake's controller with everything it reads and does faked: logind's
 * locks (which it holds, and which it may refuse), the lid (ManualLid), the
 * screens, the battery, the heat, settings.json, the agents' runs and
 * Helium's downloads; what it does lands in `events` in order.
 */

import { ManualLid } from "../../src/display-config/lid.ts";
import { InhibitStore } from "../../src/inhibit/store.ts";
import { KeepAwake } from "../../src/keepawake/controller.ts";
import type { Heat } from "../../src/keepawake/lib/thermal.ts";
import { KEEP_AWAKE_DEFAULTS } from "../../src/keepawake/settings.ts";
import type { DownloadRef, KeepAwakeSettings, RunRef } from "../../src/keepawake/types.ts";
import type { InhibitRequest, TakeLock } from "../../src/shared/logind/inhibit.ts";

export interface RigState {
  monitor: boolean;
  battery: { percent: number; discharging: boolean } | null;
  heat: Heat | null;
  settings: KeepAwakeSettings;
  runs: RunRef[];
  running: Set<string>;
  downloads: DownloadRef[];
}

export interface Rig {
  keepAwake: KeepAwake;
  /** The locks held now, by what they inhibit. */
  held: Set<string>;
  /** What logind was asked for, in order. */
  asked: InhibitRequest[];
  /** What logind refuses (polkit says no). */
  refuse: Set<string>;
  lid: ManualLid | null;
  state: RigState;
  /** lock, dark, light, sleep, and each line said, in order; `held:` lines where the test asks. */
  events: string[];
  holds: InhibitStore;
}

export function rig(options: { lid?: boolean | null; settings?: Partial<KeepAwakeSettings> } = {}): Rig {
  const held = new Set<string>();
  const asked: InhibitRequest[] = [];
  const refuse = new Set<string>();
  const events: string[] = [];
  const takeLock: TakeLock = async (request) => {
    asked.push(request);
    if (refuse.has(request.what)) throw new Error("Permission denied");
    held.add(request.what);
    return { release: () => void held.delete(request.what) };
  };
  const lid = options.lid === null ? null : new ManualLid(options.lid ?? false);
  const state: RigState = {
    monitor: false,
    battery: null,
    heat: null,
    settings: { ...KEEP_AWAKE_DEFAULTS, ...options.settings },
    runs: [],
    running: new Set(),
    downloads: [],
  };
  const holds = new InhibitStore();
  const keepAwake = new KeepAwake({
    takeLock,
    holds,
    lid,
    monitor: () => state.monitor,
    battery: () => state.battery,
    heat: () => state.heat,
    settings: () => state.settings,
    saveLid: (on) => {
      state.settings = { ...state.settings, lid: on };
    },
    lock: () => events.push("lock"),
    dark: (dark) => events.push(dark ? "dark" : "light"),
    // Sleep comes after the locks went: what is still held when it is asked for says so.
    sleep: () => events.push(held.size === 0 ? "sleep" : `sleep while holding ${[...held].join(", ")}`),
    say: (line) => events.push(`say: ${line}`),
    runs: () => state.runs,
    running: (id) => state.running.has(id),
    downloads: () => state.downloads,
  });
  return { keepAwake, held, asked, refuse, lid, state, events, holds };
}
