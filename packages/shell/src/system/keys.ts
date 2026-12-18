/**
 * The hardware keys' actions: volume, mute, brightness, media, and the trackpad's key. keymap.ts
 * binds the XF86 keys to these names; shortcuts.ts hands them here. Each
 * press changes the system through its tool and shows the on-screen display.
 *
 * On a development run (`standIn`) the volume and mute keys read the host's
 * sound and write nothing to it: what a key set is kept here and shown, as
 * Control Center's slider does (control-center/devices.ts). The sound on the
 * machine the developer is using stays as it was.
 */

import { levelOf, stepBrightness } from "./brightness.ts";
import { run as defaultRun, type Run } from "./exec.ts";
import { isMediaKey, pressMedia } from "./lib/media.ts";
import type { OsdState } from "./osd-state.ts";
import { readVolume, SINK, SOURCE, stepped, stepVolume, toggleMute, type Volume } from "./volume.ts";

/** Every binding name this module runs (the media ones are media.ts's). */
export const HARDWARE_BINDINGS: readonly string[] = [
  "volume-up",
  "volume-down",
  "volume-mute",
  "mic-mute",
  "brightness-up",
  "brightness-down",
  "media-play-pause",
  "media-play",
  "media-pause",
  "media-next",
  "media-previous",
  "trackpad-toggle",
  "trackpad-on",
  "trackpad-off",
];

/** The trackpad's switch, as the trackpad key reads and sets it (settings.json `input.touchpad.off`). */
export interface TrackpadSwitch {
  /** Whether this computer has a trackpad, as far as anyone knows. */
  present(): boolean;
  off(): boolean;
  /** Saves it; the compositor hears it from the file, as it does a switch in Settings. */
  set(off: boolean): void;
}

const flipped = (before: Volume): Volume => ({ ...before, muted: !before.muted });

export interface HardwareDeps {
  run?: Run;
  /** The on-screen display, on the screen named (none: where the person is). */
  osd: { show(state: OsdState, output?: string): void };
  /** The screen the person is on (pointer, else focused window): the keys change and show there. */
  screen?: () => Promise<string | undefined>;
  /** Monitors Dashi dims over DDC/CI: a step on the person's screen, its new level; null when it can't (the built-in backlight then). */
  monitors?: { step(connector: string, direction: "up" | "down"): Promise<number | null> };
  /** The output volume as the keys left it, for the menu bar. */
  volumeChanged?: (volume: Volume) => void;
  /** Where the backlights are, and whether brightnessctl exists (tests). */
  brightness?: { root?: string; hasBrightnessctl?: boolean };
  /** The brightness level (0..1) after a key changed it: at 0 the built-in screen goes off (screen-dark.ts). */
  brightnessChanged?: (level: number) => void;
  hasPlayerctl?: boolean;
  /** The app in front (the focused window's): its player hears the media keys first (lib/media.ts). */
  frontApp?: () => Promise<string | undefined>;
  /** A development run: the volume and mute keys write nothing to the machine. */
  standIn?: boolean;
}

export class HardwareKeys {
  private queue: Promise<unknown> = Promise.resolve();
  /** The laptop's own keys (laptop/lib/hotkeys.ts), handed in once the machine is known. */
  private machineKeys: ((name: string) => Promise<boolean>) | null = null;
  private trackpad: TrackpadSwitch | null = null;
  /** A development run's output and microphone, once a key set them: shown over the host's from then on. */
  private readonly told = new Map<string, Volume>();

  constructor(private readonly deps: HardwareDeps) {}

  /** The trackpad's switch, once the settings are there (boot/settings.ts). */
  setTrackpad(trackpad: TrackpadSwitch | null): void {
    this.trackpad = trackpad;
  }

  /** Runs this machine's own keys (Fn F5, Fn F4, the ROG key) before the generic ones. */
  setMachineKeys(run: ((name: string) => Promise<boolean>) | null): void {
    this.machineKeys = run;
  }

  /**
   * Runs the binding if it is a hardware key (false if it is not). Presses
   * run one after another, so a held key cannot interleave its reads and
   * writes.
   */
  run(name: string): Promise<boolean> {
    if (!HARDWARE_BINDINGS.includes(name)) return this.machineKeys?.(name) ?? Promise.resolve(false);
    const result = this.queue.then(() => this.perform(name));
    this.queue = result.catch(() => {});
    return result.then(() => true);
  }

  private async perform(name: string): Promise<void> {
    const run = this.deps.run ?? defaultRun;
    if (isMediaKey(name)) {
      await pressMedia(run, name, this.deps.hasPlayerctl, await this.deps.frontApp?.().catch(() => undefined));
      return;
    }
    if (name.startsWith("trackpad-")) return this.pressTrackpad(name);
    switch (name) {
      case "volume-up":
      case "volume-down": {
        const direction = name === "volume-up" ? "up" : "down";
        const volume = this.deps.standIn ? await this.pretend(run, SINK, (before) => stepped(before, direction)) : await stepVolume(run, direction);
        if (volume) this.volume(volume);
        return;
      }
      case "volume-mute": {
        const volume = this.deps.standIn ? await this.pretend(run, SINK, flipped) : await toggleMute(run);
        if (volume) this.volume(volume);
        return;
      }
      case "mic-mute": {
        const mic = this.deps.standIn ? await this.pretend(run, SOURCE, flipped) : await toggleMute(run, SOURCE);
        if (mic) this.deps.osd.show({ kind: "mic", muted: mic.muted });
        return;
      }
      case "brightness-up":
      case "brightness-down":
        return this.brightness(run, name === "brightness-up" ? "up" : "down");
    }
  }

  /**
   * The screen the person is on, if a monitor Dashi dims over DDC/CI; else
   * the built-in backlight, as on a monitor without DDC/CI. The display shows
   * on the person's screen either way.
   */
  private async brightness(run: Run, direction: "up" | "down"): Promise<void> {
    const output = await this.deps.screen?.();
    const external = output === undefined ? null : await this.deps.monitors?.step(output, direction);
    if (external !== null && external !== undefined) {
      this.deps.osd.show({ kind: "brightness", level: external }, output);
      return;
    }
    const light = await stepBrightness(run, direction, this.deps.brightness);
    if (!light) return;
    this.deps.brightnessChanged?.(levelOf(light));
    this.deps.osd.show({ kind: "brightness", level: levelOf(light) }, output);
  }

  /** The trackpad key: off and on, kept in the settings, with the on-screen display. Nothing on a computer without a trackpad. */
  private pressTrackpad(name: string): void {
    const trackpad = this.trackpad;
    if (!trackpad?.present()) return;
    const off = name === "trackpad-toggle" ? !trackpad.off() : name === "trackpad-off";
    if (off !== trackpad.off()) trackpad.set(off);
    this.deps.osd.show({ kind: "trackpad", on: !off });
  }

  /** A development run's key: `change` made to what was last told (the host's volume, read, the first time), and nothing written. */
  private async pretend(run: Run, target: string, change: (before: Volume) => Volume): Promise<Volume | null> {
    const before = this.told.get(target) ?? (await readVolume(run, target));
    if (before === null) return null;
    const next = change(before);
    this.told.set(target, next);
    return next;
  }

  private volume(volume: Volume): void {
    this.deps.volumeChanged?.(volume);
    this.deps.osd.show({ kind: "volume", level: volume.level, muted: volume.muted });
  }
}
