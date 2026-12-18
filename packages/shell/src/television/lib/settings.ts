/**
 * The TV's settings (docs/tv/design.md, "Settings"): the few a TV needs, each a line whose value a remote changes in
 * place. Those Dashi's settings already describe are read and changed through their registry, so a TV and a desktop
 * keep the same file; the PIN and automatic sign-in go through `dashi-signin`, which asks who it is.
 */

import type { TvSetting } from "@dashi/ui/tv";
import type { SettingsStore } from "../../settings-app/index.ts";
import { accepts, describeValue, type RegistryStores, type SettingId, type SettingValue, settingRow, valueOf } from "../../settings-app/registry/index.ts";
import type { ChangeResult, SignIn, SignInState } from "../../shared/accounts/index.ts";
import { clockPrefsFrom, usesHour24 } from "../../shared/time/index.ts";
import type { SoundStore } from "../../sound/index.ts";
import type { Network } from "../../system/index.ts";
import { BUNDLED, chosenTile, DEFAULT_WALLPAPER_MODE, patchFor, wallpaperTiles } from "../../wallpaper/index.ts";
import { TV_PRINT_STYLE } from "./motion.ts";

type Step = 1 | -1;

export interface TvSettingsNeeds {
  stores: RegistryStores & { settings: SettingsStore };
  sound: Pick<SoundStore, "subscribe" | "getSnapshot" | "choose">;
  network: { subscribe(listener: () => void): () => void; getSnapshot(): { network: Network | null } };
  signIn: SignIn;
  /** Asks for a new PIN. */
  choosePin: (onChosen: (pin: string) => void) => void;
  user: string;
  version: string;
}

/** The registry's rows a TV has, with the names they have there where the desktop's lean on their pane. */
const ROWS: readonly { id: SettingId; name?: string }[] = [
  { id: "accessibility/text-size" },
  { id: "battery/turn-display-off", name: "Turn the screen off after" },
  { id: "accessibility/increase-contrast" },
  { id: "accessibility/reduce-motion" },
];

const PIN_WORDS = { none: "Not set", set: "Set", off: "Off until the password is given" } as const;

const around = <T>(list: readonly T[], at: number, step: Step): T | undefined => list[(at + step + list.length) % list.length];
const onOff = (on: boolean): string => (on ? "On" : "Off");
const capital = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);

function networkWords(network: Network | null): string {
  if (!network) return "Unknown";
  return network.kind === "wifi" ? network.ssid : network.kind === "wired" ? "Connected by cable" : "Not connected";
}

export class TvSettings {
  private shown: readonly TvSetting[] = [];
  private signIn: SignInState | null = null;
  /** What a line says instead of its value: being asked for, or why it didn't change. */
  private readonly said = new Map<string, string>();
  private readonly listeners = new Set<() => void>();
  private readonly stops: (() => void)[];

  constructor(private readonly needs: TvSettingsNeeds) {
    const changed = (): void => this.publish();
    const { stores, sound, network } = needs;
    this.stops = [stores.settings.subscribe(changed), sound.subscribe(changed), network.subscribe(changed)];
    this.shown = this.lines();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getSnapshot = (): readonly TvSetting[] => this.shown;

  /** The PIN and automatic sign-in as they are now; nothing else has to be asked for. */
  async refresh(): Promise<void> {
    this.said.clear();
    this.signIn = await this.needs.signIn.read().catch(() => null);
    this.publish();
  }

  close(): void {
    for (const stop of this.stops) stop();
  }

  step(id: string, step: Step): void {
    this.said.delete(id);
    if (id === "wallpaper") this.stepWallpaper(step);
    else if (id === "style") this.needs.stores.settings.patch("wallpaper", { style: this.moves() ? "static" : "live" });
    else if (id === "sound") this.stepSound(step);
    else if (id === "clock") this.needs.stores.settings.patch("clock", { hour24: !this.hour24() });
    else if (id === "automatic") void this.change(id, this.needs.signIn.setAutomatic(!this.signsIn()));
    else if (id === "pin") this.needs.choosePin((pin) => void this.change(id, this.needs.signIn.setPin(pin)));
    else if (id === "pin-remove") void this.change("pin", this.needs.signIn.setPin(null));
    else this.stepRow(id, step);
    this.publish();
  }

  private stepRow(id: string, step: Step): void {
    const own = ROWS.find((each) => each.id === id);
    if (!own) return;
    const row = settingRow(own.id);
    const value = valueOf(row, this.needs.stores);
    const options = row.options ?? [];
    const next: SettingValue | undefined =
      typeof value === "boolean"
        ? !value
        : around(
            options,
            options.findIndex((option) => option.value === value),
            step,
          )?.value;
    if (row.value && accepts(row.value.schema, next)) row.value.set(this.needs.stores, next);
  }

  private wallpaper() {
    const { wallpaper } = this.needs.stores.settings.getSnapshot().data;
    const tiles = wallpaperTiles(wallpaper.photos ?? []);
    const chosen = chosenTile({ ...wallpaper, mode: wallpaper.mode ?? DEFAULT_WALLPAPER_MODE });
    return { tiles, at: tiles.findIndex((tile) => tile.ref === chosen) };
  }

  private stepWallpaper(step: Step): void {
    const { tiles, at } = this.wallpaper();
    const next = around(tiles, at, step);
    if (next) this.needs.stores.settings.patch("wallpaper", patchFor(next.ref));
  }

  private stepSound(step: Step): void {
    const { outputs } = this.needs.sound.getSnapshot();
    const next = around(
      outputs,
      outputs.findIndex((output) => output.current),
      step,
    );
    if (next) void this.needs.sound.choose(next.id);
  }

  /** The prints move: what the person chose, or what a TV does until then. */
  private moves = (): boolean => (this.needs.stores.settings.getSnapshot().data.wallpaper.style ?? TV_PRINT_STYLE) === "live";
  private hour24 = (): boolean => usesHour24(clockPrefsFrom(this.needs.stores.settings.getSnapshot().data));
  private signsIn = (): boolean => this.signIn?.automatic === this.needs.user;

  /** A change that asks who it is first, on polkit's sheet. */
  private async change(id: string, asked: Promise<ChangeResult>): Promise<void> {
    this.said.set(id, "Waiting for the password");
    this.publish();
    const result = await asked.catch((): ChangeResult => ({ ok: false, message: "That could not be changed." }));
    await this.refresh();
    if (result.ok) return;
    this.said.set(id, result.message);
    this.publish();
  }

  private lines(): TvSetting[] {
    const { stores, sound, network, version } = this.needs;
    const { tiles, at } = this.wallpaper();
    const { outputs } = sound.getSnapshot();
    const output = outputs.find((each) => each.current);
    const rows = ROWS.map(({ id, name }): TvSetting => {
      const row = settingRow(id);
      const value = valueOf(row, stores);
      return { id, name: name ?? row.name ?? row.title, words: value === null ? "" : capital(describeValue(row, value)), acts: true };
    });
    const own: TvSetting[] = [
      { id: "wallpaper", name: "Wallpaper", words: tiles[at]?.title ?? BUNDLED[0]?.title ?? "", acts: true },
      { id: "style", name: "Wallpaper style", words: this.moves() ? "Live" : "Static", acts: true },
      ...rows,
      { id: "clock", name: "24-hour time", words: onOff(this.hour24()), acts: true },
      { id: "sound", name: "Sound plays on", words: output?.label ?? "Nothing", acts: outputs.length > 1 },
      ...this.signInLines(),
      { id: "network", name: "Network", words: networkWords(network.getSnapshot().network), acts: false },
      { id: "version", name: "Dashi", words: version, acts: false },
    ];
    return own.map((line) => ({ ...line, words: this.said.get(line.id) ?? line.words }));
  }

  /** None where `dashi-signin` isn't installed. */
  private signInLines(): TvSetting[] {
    if (!this.signIn) return [];
    const { pin, automatic } = this.signIn;
    return [
      { id: "automatic", name: "Sign in automatically", words: automatic === null || this.signsIn() ? onOff(this.signsIn()) : `As ${automatic}`, acts: true },
      { id: "pin", name: "PIN", words: PIN_WORDS[pin], acts: true, asks: true },
      ...(pin === "none" ? [] : [{ id: "pin-remove", name: "Remove the PIN", words: "", acts: true, asks: true }]),
    ];
  }

  private publish(): void {
    const next = this.lines();
    if (JSON.stringify(next) === JSON.stringify(this.shown)) return;
    this.shown = next;
    for (const listener of this.listeners) listener();
  }
}
