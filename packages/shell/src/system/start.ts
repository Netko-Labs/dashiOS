/** Starts the system services the shell shows: the status store and the hardware keys. */

import type { MonitorsApi } from "../hardware/index.ts";
import { followOutputVolume, type PipeWireWatch } from "../sound/index.ts";
import { HardwareKeys } from "./keys.ts";
import { watchCharger } from "./lib/charger.ts";
import { openOsdSurface } from "./lib/osd-panel.tsx";
import { type ScreenHost, startScreenDark } from "./lib/screen-dark.ts";
import { MonitorLights } from "./monitor-lights.ts";
import type { Network } from "./network.ts";
import { OSD, OsdController } from "./osd-state.ts";
import { PointerDevices, type PointerSource } from "./pointers.ts";
import { type SystemSources, SystemStore, systemSources } from "./store.ts";

export interface System {
  /** For the menu bar. */
  store: SystemStore;
  /** For the keymap's hardware key bindings. */
  hardware: HardwareKeys;
  /** The on-screen display, for keys handled elsewhere (the laptop's, laptop/). */
  osd: OsdController;
  /** Which kinds of pointer device are connected (Settings › Trackpad, the trackpad key). */
  pointers: PointerDevices;
  /** The external screens Dashi dims over DDC/CI (Control Center, Settings › Displays, the keys). */
  monitors: MonitorLights;
  /** Brightness changed to `level` (0..1) elsewhere (Control Center): at 0 the built-in screen goes off. */
  brightnessChanged(level: number): void;
  close(): void;
}

export interface SystemOptions {
  /**
   * The network for the menu bar, in place of `nmcli`'s answer (and in place of
   * watching `nmcli monitor`): a development run whose Wi-Fi is a stand-in.
   */
  network?: () => Network;
  /** Calls `onChange` when that network changes, in place of watching `nmcli monitor`. */
  monitor?: (onChange: () => void) => () => void;
  /** dashi-comp, to turn the built-in screen off at brightness 0 (none: the backlight alone). */
  compositor?: ScreenHost | null;
  /** dashi-comp, for which pointer devices are connected (none: not known). */
  pointers?: PointerSource | null;
  /** The session's PipeWire watcher: the bar's speaker follows it instead of polling. */
  pipewire?: PipeWireWatch;
  /** A development run: the volume and mute keys write nothing to the machine (keys.ts). */
  standIn?: boolean;
  /** The screen the person is on: the keys dim it, and the on-screen display shows there. */
  screen?: () => Promise<string | undefined>;
  /** The app in front: its player hears the media keys first (keys.ts). */
  frontApp?: () => Promise<string | undefined>;
  /** External monitors over DDC/CI (dashi-hardware); none: only the built-in screen dims. */
  monitors?: MonitorsApi | null;
}

export function startSystem(options: SystemOptions = {}): System {
  const { network } = options;
  const pipewire = options.pipewire;
  const sources: SystemSources = {
    ...systemSources(),
    ...(pipewire?.available ? { followVolume: followOutputVolume(pipewire) } : {}),
  };
  const store = network ? new SystemStore({ ...sources, network: async () => network() }, options.monitor ?? (() => () => {})) : new SystemStore(sources);
  const osd = new OsdController(openOsdSurface, OSD.hideMs, options.screen);
  const monitors = new MonitorLights(options.monitors ?? null);
  const stopMonitors = monitors.start();
  const dark = options.compositor ? startScreenDark(options.compositor) : null;
  const brightnessChanged = (level: number): void => void dark?.then((screen) => screen.follow(level));
  const hardware = new HardwareKeys({
    osd,
    volumeChanged: (volume) => store.publish("volume", volume),
    brightnessChanged,
    monitors,
    ...(options.screen ? { screen: options.screen } : {}),
    ...(options.frontApp ? { frontApp: options.frontApp } : {}),
    ...(options.standIn ? { standIn: true } : {}),
  });
  const pointers = new PointerDevices();
  const stopPointers = options.pointers ? pointers.follow(options.pointers) : () => {};
  const stopCharger = watchCharger(store, osd);
  store.start();
  return {
    store,
    hardware,
    osd,
    pointers,
    monitors,
    brightnessChanged,
    close() {
      stopMonitors();
      stopPointers();
      stopCharger();
      store.stop();
      osd.hide();
    },
  };
}
