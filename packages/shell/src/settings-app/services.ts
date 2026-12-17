/**
 * What the machine panes of System Settings (Network, Bluetooth, Sound,
 * Battery & Power, Users & Accounts) read and change. Wi-Fi, Bluetooth, and
 * the sound outputs are the stores Control Center already runs, so a switch
 * flipped in either place is seen in the other; the rest are made here. On a
 * development run every one of them is a stand-in or keeps its writes in
 * memory (system/stand-in.ts), as Wi-Fi and Bluetooth do.
 */

import { AccountStore, type AccountsSetup, chooseAccounts, PasswordChangePrompt, PinPrompt, type WindowPlace } from "../accounts/index.ts";
import type { BatteryMonitor } from "../battery/index.ts";
import type { BluetoothStore } from "../bluetooth/index.ts";
import type { DeviceStore } from "../control-center/index.ts";
import type { AutoRefresh } from "../display-config/index.ts";
import type { KeepAwakeSource } from "../keepawake/types.ts";
import type { Laptop } from "../laptop/index.ts";
import { holdingBar } from "../menubar/bar-hold.ts";
import { fakeNetInfo, NetInfoStore, nmcliNetInfo } from "../network/index.ts";
import { openOverlay } from "../overlay.tsx";
import { fakeLid, logindLid } from "../power/index.ts";
import {
  type AppMixer,
  type AudioBackend,
  fakeMeter,
  inputsOf,
  type LevelMeter,
  LevelsStore,
  type PipeWireWatch,
  pipewireMeter,
  SoundStore,
  type StreamMeters,
  shadowLevels,
  streamMeters,
  wpctlLevels,
} from "../sound/index.ts";
import { readBatteryDetails } from "../system/battery-details.ts";
import { EnergyStore } from "../system/energy.ts";
import { run } from "../system/exec.ts";
import type { MonitorLights } from "../system/monitor-lights.ts";
import { powerProfiles, shadowProfiles } from "../system/profiles.ts";
import { type Nesting, standsIn } from "../system/stand-in.ts";
import type { SystemStore } from "../system/store.ts";
import { systemBus } from "../system/system-bus.ts";
import type { WifiNetwork, WifiStore } from "../wifi/index.ts";

/** The stores Control Center runs, which the panes share (menus/start.tsx hands them over). */
export interface SharedStores {
  wifi: WifiStore;
  devices: DeviceStore;
  bluetooth: BluetoothStore;
  /** The outputs, as Control Center's Sound page lists them. */
  sound: SoundStore;
  audio: AudioBackend;
  /** The apps' sound: Settings › Sound's Apps card and who uses the microphone. */
  mixer?: AppMixer;
  /** The session's PipeWire watcher, which the levels follow (sound/apps/watch.ts). */
  pipewire?: PipeWireWatch;
  /** The external screens Dashi dims over DDC/CI (Settings › Displays' brightness row). */
  screens?: MonitorLights;
  /** Asks for a Wi-Fi network's password on its own sheet. */
  askWifiPassword(network: WifiNetwork): void;
}

export interface PaneServices extends SharedStores {
  netinfo: NetInfoStore;
  inputs: SoundStore;
  levels: LevelsStore;
  meter: LevelMeter;
  /** The mixer's meters, one per app or stream on screen (sound/stream-meters.ts). */
  meters: StreamMeters;
  energy: EnergyStore;
  /** The battery's history, draw, energy users, and insights (battery/); null without one. */
  battery: BatteryMonitor | null;
  /** The power modes, the charge limit, the keyboard light, the graphics card (laptop/); null in tests. */
  laptop: Laptop | null;
  /** Automatic refresh rate for the built-in screen (display-config/auto-refresh.ts); null without the display manager. */
  refresh: AutoRefresh | null;
  /** Keep Awake (keepawake/): its group in Battery & power; null in tests and before it starts. */
  keepAwake: KeepAwakeSource | null;
  account: AccountStore;
  /** Opens the password sheet; `needsCurrent` asks for the current password first. */
  changePassword(needsCurrent: boolean): void;
  /** Opens the PIN's sheet, and sets the one chosen. */
  choosePin(): void;
  close(): void;
}

export interface ServicesOptions {
  shared: SharedStores;
  system: Pick<SystemStore, "publish">;
  env?: Record<string, string | undefined>;
  nesting?: Nesting;
  /** The accounts to use in place of the chosen ones (tests). */
  accounts?: AccountsSetup;
  /** The shell's battery monitor. */
  battery?: BatteryMonitor | null;
  /** The shell's laptop (laptop/start.ts). */
  laptop?: Laptop | null;
  /** The shell's Automatic refresh rate. */
  refresh?: AutoRefresh | null;
  /** The shell's Keep Awake. */
  keepAwake?: KeepAwakeSource | null;
  /** Where Settings' window is, for the password sheet to hang from (accounts/prompt.tsx). */
  settingsPlace?: () => Promise<WindowPlace | null>;
}

export function createPaneServices(options: ServicesOptions): PaneServices {
  const { shared, system } = options;
  const fake = standsIn(options.env ?? process.env, options.nesting);
  const accounts = options.accounts ?? chooseAccounts(options.env ?? process.env, options.nesting);
  const real = wpctlLevels(run, shared.pipewire);
  const energy = new EnergyStore({
    battery: () => readBatteryDetails(),
    profiles: fake ? shadowProfiles(powerProfiles(systemBus())) : powerProfiles(systemBus()),
    lid: fake ? fakeLid() : logindLid(),
  });
  // Settings' sheet: while it has the keyboard the bar still says System Settings (bar-hold.ts).
  const prompt = new PasswordChangePrompt(holdingBar(openOverlay), accounts.passwords, options.settingsPlace);
  const pins = new PinPrompt(holdingBar(openOverlay), options.settingsPlace);
  const account = new AccountStore(accounts.backend);
  return {
    ...shared,
    battery: options.battery ?? null,
    laptop: options.laptop ?? null,
    refresh: options.refresh ?? null,
    keepAwake: options.keepAwake ?? null,
    netinfo: new NetInfoStore(fake ? fakeNetInfo() : nmcliNetInfo(run)),
    inputs: new SoundStore(inputsOf(shared.audio)),
    levels: new LevelsStore(fake ? shadowLevels(real) : real, (volume) => system.publish("volume", volume)),
    meter: fake ? fakeMeter() : pipewireMeter(),
    // A development run's meters move by themselves: nothing listens to the developer's machine.
    meters: streamMeters((serial) => (fake ? fakeMeter(serial) : pipewireMeter(undefined, serial))),
    energy,
    account,
    changePassword: (needsCurrent) => prompt.change(needsCurrent),
    choosePin: () => pins.choose((pin) => void account.setPin(pin)),
    close() {
      prompt.close();
      pins.close();
      accounts.backend.close();
    },
  };
}
