/**
 * The machine as Control Center's tiles see it (catalog.ts `ControlSnapshot`),
 * read from the stores the panel is given: the radios and sliders
 * (devices.ts), the switches (shared/control-center/flags.ts), the network and the battery
 * (system/store.ts), Bluetooth's devices, and the laptop's power modes,
 * keyboard light and graphics card, whether the screens mirror, and what a
 * player plays (the widgets' MPRIS source, for the Now Playing tile).
 */

import { useSyncExternalStore } from "react";
import { batteryTime } from "../../battery/panel-numbers.ts";
import type { BluetoothStore } from "../../bluetooth/store.ts";
import { type MirrorStore, useMirror } from "../../display-config/mirror.ts";
import { cardState, type GraphicsController, shownMode } from "../../graphics/controller.ts";
import { GRAPHICS_LABEL } from "../../graphics/policy.ts";
import { lidShown } from "../../keepawake/bar-item.tsx";
import { useCountdownNow } from "../../keepawake/countdown.ts";
import type { KeepAwakeSnapshot, KeepAwakeSource } from "../../keepawake/types.ts";
import { tileLine } from "../../keepawake/words.ts";
import type { Laptop } from "../../laptop/start.ts";
import { keyboardLight, type LaptopSnapshot, lightLabel } from "../../laptop/store.ts";
import type { ModeSnapshot } from "../../power/modes/store.ts";
import { type FlagsStore, useFlags } from "../../shared/control-center/index.ts";
import type { SoundStore } from "../../sound/index.ts";
import type { MonitorLights, ScreenLight } from "../../system/monitor-lights.ts";
import { type SystemStore, useSystem } from "../../system/store.ts";
import type { ControlSnapshot } from "../catalog.ts";
import { BUILT_IN, type DeviceStore, type DimmableScreen, useDevices } from "../devices.ts";

const NONE = { subscribe: () => () => {}, getSnapshot: () => null };

function useStore<T>(store: { subscribe: (listener: () => void) => () => void; getSnapshot: () => T } | null): T | null {
  const source = store ?? NONE;
  return useSyncExternalStore(source.subscribe, source.getSnapshot) as T | null;
}

export interface SnapshotSources {
  devices: DeviceStore;
  sound?: SoundStore;
  flags: FlagsStore;
  system: SystemStore;
  bluetooth: BluetoothStore;
  laptop?: Laptop;
  /** The charge limit in percent now; null without one. */
  chargeLimit?: () => number | null;
  /** Mirroring the screens; without it there is no Mirroring tile. */
  mirror?: MirrorStore;
  /** What a player plays (widgets/lib/sources/media.ts); without it there is no Now Playing tile. */
  media?: NowPlayingSource;
  /** Keep Awake (keepawake/); without it there is no Keep Awake tile. */
  keepAwake?: KeepAwakeSource;
  /** The monitors Dashi dims over DDC/CI; without it, the built-in screen alone. */
  screens?: MonitorLights;
  /** The screen Control Center opened on: its Display slider dims that one. */
  screen?: string;
}

/** The screens Dashi can dim, the one Control Center is on first; the built-in one when it has a backlight. */
function dimmable(builtIn: number | null, lights: readonly ScreenLight[], here: string | undefined): DimmableScreen[] {
  const all: DimmableScreen[] = [
    ...(builtIn === null ? [] : [{ ...BUILT_IN, level: builtIn }]),
    ...lights.map((light) => ({ id: light.connector, name: light.name, level: light.level })),
  ];
  const first = all.find((screen) => screen.id === here) ?? all[0];
  return first ? [first, ...all.filter((screen) => screen !== first)] : [];
}

/** The player Control Center reads and drives (CC-7): the widgets' `Media`. */
export interface NowPlayingSource {
  subscribe(listener: () => void): () => void;
  getSnapshot(): { title: string; artist: string; name: string; playing: boolean; art: string; length?: number; position?: number; positionAt?: number } | null;
  command(member: "PlayPause" | "Next" | "Previous"): Promise<void>;
  /** Brings the player's window forward. */
  raise?(): Promise<void>;
}

/** The tile's words and cover from what plays: "Harbour Lights · Helium"; a cover only as a local file. */
export function nowPlaying(playing: ReturnType<NowPlayingSource["getSnapshot"]>): ControlSnapshot["playing"] {
  if (!playing) return null;
  const cover = playing.art.startsWith("file://") ? decodeURIComponent(playing.art.slice("file://".length)) : null;
  const { length, position, positionAt } = playing;
  const timeline = length && length > 0 && position !== undefined && positionAt !== undefined ? { timeline: { length, position, positionAt } } : {};
  return {
    ...timeline,
    title: playing.title,
    detail: [playing.artist, playing.name].filter((part) => part !== "").join(" · "),
    playing: playing.playing,
    cover,
  };
}

/** The graphics tile's words, as the laptop row had them. */
function graphicsTile(graphics: GraphicsController | undefined, snapshot: ReturnType<GraphicsController["getSnapshot"]> | null): ControlSnapshot["graphics"] {
  if (!graphics || !snapshot || !snapshot.hasCard || !(snapshot.switchable || snapshot.lost)) return null;
  const mode = shownMode(snapshot);
  return {
    label: "Graphics",
    detail: snapshot.lost
      ? "Not responding"
      : mode
        ? `${GRAPHICS_LABEL[mode]}${cardState(snapshot) ? ` · ${cardState(snapshot)}` : ""}`
        : cardState(snapshot) || "Graphics",
    on: !snapshot.lost && mode !== "integrated",
    lost: snapshot.lost !== null,
  };
}

/** The Keep Awake tile's state: on or off, its line ("Off", "Off · Firefox", "On · 1 h 24 min"), the laptop leading it. */
export function keepAwakeTile(snapshot: KeepAwakeSnapshot | null, apps: readonly string[], now: number): ControlSnapshot["keepAwake"] {
  return snapshot ? { on: snapshot.on, detail: tileLine(snapshot, now, apps), lid: lidShown(snapshot) } : null;
}

export function useControlSnapshot(sources: SnapshotSources): ControlSnapshot {
  const devices = useDevices(sources.devices);
  const flags = useFlags(sources.flags);
  const { network, battery } = useSystem(sources.system);
  const bluetooth = useStore(sources.bluetooth);
  const machine = useStore<LaptopSnapshot>(sources.laptop?.store ?? null);
  const modes = useStore<ModeSnapshot>(sources.laptop?.modes ?? null);
  const graphics = useStore(sources.laptop?.graphics ?? null);
  const light = machine?.laptop ? keyboardLight(machine) : null;
  const limit = sources.chargeLimit?.() ?? null;
  const mirror = useMirror(sources.mirror);
  const output = useStore(sources.sound ?? null)?.outputs.find((item) => item.current)?.label;
  const playing = useStore(sources.media ?? null);
  const awake = useStore<KeepAwakeSnapshot>(sources.keepAwake ?? null);
  const now = useCountdownNow(awake?.until ?? null);
  const screens = dimmable(devices.brightness, useStore(sources.screens ?? null) ?? [], sources.screen);
  return {
    wifi: devices.wifi,
    network: network ? (network.kind === "wifi" ? { kind: "wifi", ssid: network.ssid, bars: network.bars } : network) : null,
    bluetooth: devices.bluetooth,
    bluetoothDevice: bluetooth?.mine.find((device) => device.connected)?.name ?? null,
    // The screen it is on when Dashi dims that one, else the built-in screen, else the first monitor it dims (CC-5).
    brightness: screens[0]?.level ?? null,
    ...(screens.length > 0 ? { screens } : {}),
    volume: devices.volume,
    ...(output ? { output } : {}),
    dnd: flags.dnd,
    dark: flags.dark,
    night: flags.night,
    power: machine?.laptop && modes && modes.available.length > 0 ? { choice: modes.choice, mode: modes.effective?.mode ?? null } : null,
    light: light ? { ...light, name: lightLabel(light.level, light.max) } : null,
    graphics: graphicsTile(sources.laptop?.graphics, graphics),
    battery: battery ? { percent: battery.percent, charging: battery.state === "charging", limit, time: batteryTime(battery, limit) } : null,
    hotspot: devices.hotspot,
    mirroring: sources.mirror && mirror.screens >= 2 ? mirror.on : null,
    playing: nowPlaying(playing),
    keepAwake: keepAwakeTile(
      awake,
      (sources.keepAwake?.apps() ?? []).map((app) => app.name),
      now,
    ),
  };
}
