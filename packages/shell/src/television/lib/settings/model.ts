/**
 * The TV's settings (docs/tv/design.md, "Settings"; decisions.md D1756): sections down the left, each made of a part's
 * lines (part.ts). Those Dashi's settings already describe are read and changed through their registry, so a TV and a
 * desktop keep the same file; the system's (the screen, the network, the time zone) go through the desktop's own
 * stores and helpers, and ask who it is where the system does.
 */

import type { TvSettingsSection } from "@dashi/ui/tv";
import { type AboutNeeds, AboutPart } from "./about.ts";
import { lookPart, type Stores } from "./basics.ts";
import { type BluetoothNeeds, BluetoothPart } from "./bluetooth.ts";
import { type DisplayNeeds, DisplayPart } from "./display.ts";
import { type HomeNeeds, HomePart } from "./home.ts";
import { type NetworkNeeds, NetworkPart } from "./network.ts";
import type { Part, Step } from "./part.ts";
import { SECTIONS, type SectionId } from "./sections.ts";
import { type SignInNeeds, SignInPart } from "./sign-in.ts";
import { type SoundNeeds, SoundPart } from "./sound.ts";
import { TimePart } from "./time.ts";
import { type UpdatesNeeds, UpdatesPart } from "./updates.ts";
import { type VoiceNeeds, VoicePart } from "./voice.ts";

export interface TvSettingsNeeds extends SignInNeeds, Omit<DisplayNeeds, "stores">, Omit<NetworkNeeds, "askText">, Omit<VoiceNeeds, "stores"> {
  stores: Stores;
  sound: SoundNeeds;
  bluetooth: Omit<BluetoothNeeds, "askText">;
  home: Omit<HomeNeeds, "askText">;
  updates: UpdatesNeeds;
  region: ConstructorParameters<typeof TimePart>[0]["region"];
  /** A question typed with the TV's keys (prompts.tsx). */
  askText: NetworkNeeds["askText"];
  about: AboutNeeds;
}

export class TvSettings {
  private shown: readonly TvSettingsSection[] = [];
  private readonly parts: Partial<Record<SectionId, Part>>;
  private readonly listeners = new Set<() => void>();
  private readonly stops: (() => void)[];

  constructor(needs: TvSettingsNeeds) {
    const { stores, askText } = needs;
    this.parts = {
      display: new DisplayPart({ ...needs, stores }),
      sound: new SoundPart(needs.sound),
      network: new NetworkPart(needs),
      bluetooth: new BluetoothPart({ ...needs.bluetooth, askText }),
      time: new TimePart({ stores, region: needs.region, askText }),
      voice: new VoicePart({ ...needs, stores }),
      home: new HomePart({ ...needs.home, askText }),
      look: lookPart(stores),
      signin: new SignInPart(needs),
      updates: new UpdatesPart(needs.updates),
      about: new AboutPart(needs.about),
    };
    this.stops = Object.values(this.parts).map((part) => part.subscribe(() => this.publish()));
    this.shown = this.sections();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getSnapshot = (): readonly TvSettingsSection[] => this.shown;

  /** The home is being opened: each part reads again what it doesn't follow. */
  async refresh(): Promise<void> {
    await Promise.all(Object.values(this.parts).map((part) => part.refresh?.()));
    this.publish();
  }

  close(): void {
    for (const stop of this.stops) stop();
    for (const part of Object.values(this.parts)) part.close?.();
  }

  step(id: string, step: Step): void {
    for (const part of Object.values(this.parts)) if (part.step(id, step)) break;
    this.publish();
  }

  private sections(): TvSettingsSection[] {
    return SECTIONS.map((section) => ({ ...section, lines: this.parts[section.id]?.lines() ?? [] }));
  }

  private publish(): void {
    const next = this.sections();
    if (JSON.stringify(next) === JSON.stringify(this.shown)) return;
    this.shown = next;
    for (const listener of this.listeners) listener();
  }
}
