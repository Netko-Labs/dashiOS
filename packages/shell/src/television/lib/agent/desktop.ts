/**
 * What Dashi's tools reach on a TV (agents/desktop/types.ts's Desktop; decisions.md D1753): the stores the TV's shell
 * runs, the same ones its Settings and home use. A TV has no Dock, Spaces, menu bar, Setup Assistant, clipboard history
 * or screen recorder, so those tools find nothing; the machine panes' stores (network, Bluetooth, power, the account)
 * are the desktop Settings', which a TV doesn't start: their tools say so rather than reach into the desktop.
 */

import type { Desktop } from "../../../agents/index.ts";
import type { Compositor } from "../../../compositor/index.ts";
import { startForceQuit } from "../../../force-quit/index.ts";
import type { NotificationStore } from "../../../notifications/index.ts";
import { type RegionStore, regionDesktop } from "../../../region/index.ts";
import type { MachineDesktop, SettingsStore } from "../../../settings-app/index.ts";
import { controlFlags } from "../../../shared/control-center/index.ts";

export interface TvDesktopNeeds {
  compositor: Compositor;
  notifications: Pick<NotificationStore, "getSnapshot" | "remove" | "notify">;
  settings: SettingsStore;
  region: RegionStore;
  wifi: Desktop["wifi"];
  lock: () => void;
}

const NOT_ON_A_TV = "This isn’t on a TV yet: ask the person to use the TV’s Settings.";
const notHere = (): Promise<never> => Promise.reject(new Error(NOT_ON_A_TV));

/** The machine panes' tools, each refusing in words the agent can pass on. */
export const tvMachine = (): MachineDesktop => ({
  network: notHere,
  bluetooth: notHere,
  setBluetoothConnection: notHere,
  sound: notHere,
  setSoundOutput: notHere,
  setVolume: notHere,
  setAppVolume: notHere,
  setAppInput: notHere,
  power: notHere,
  setPowerProfile: notHere,
  account: notHere,
});

/** Returns the Desktop and its close. */
export function tvDesktop(needs: TvDesktopNeeds): { desktop: Desktop; close: () => void } {
  const forceQuit = startForceQuit(needs.compositor);
  const desktop: Desktop = {
    notifications: needs.notifications,
    flags: controlFlags(),
    wifi: needs.wifi,
    forceQuit,
    settings: needs.settings,
    machine: tvMachine(),
    region: regionDesktop(needs.region, needs.settings),
    setup: { open: () => {} },
    lock: needs.lock,
  };
  return { desktop, close: () => forceQuit.close() };
}
