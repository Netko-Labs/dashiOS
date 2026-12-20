/**
 * Sound (docs/tv/design.md, "Settings"; decisions.md D1759): the volume, which Left and Right step a tenth at a time;
 * Dashi's voice, the `speak` set dashi-voice fetches (got with Center, removed with Center twice, its size said either
 * way); and where sound plays, among the outputs plugged in.
 */

import type { TvSetting } from "@dashi/ui/tv";
import type { LevelsStore, SoundStore } from "../../../sound/index.ts";
import type { Volume } from "../../../system/index.ts";
import { type ModelsView, sizeWords } from "../../../voice/index.ts";
import { around, type Followed, followAll, type Part, Said, type Step } from "./part.ts";

/** The voice's models, once the voice is up (voice/models.ts). */
export interface SpeechModels extends Followed {
  getSnapshot(): ModelsView;
  fetch(sets?: readonly string[]): Promise<void>;
  pause(): Promise<void>;
  remove(sets?: readonly string[]): Promise<void>;
  refresh(): Promise<void>;
}

/** Where the voice's models come in once the voice has started (main.tsx starts it after the home is up). */
export class SpeechSlot {
  private models: SpeechModels | null = null;
  private off: (() => void) | null = null;
  private readonly listeners = new Set<() => void>();

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  get current(): SpeechModels | null {
    return this.models;
  }

  fill(models: SpeechModels): void {
    this.off?.();
    this.models = models;
    this.off = models.subscribe(() => this.tell());
    void models.refresh();
    this.tell();
  }

  close(): void {
    this.off?.();
  }

  private tell(): void {
    for (const listener of this.listeners) listener();
  }
}

export interface SoundNeeds {
  outputs: Pick<SoundStore, "subscribe" | "getSnapshot" | "choose">;
  levels: Pick<LevelsStore, "subscribe" | "getSnapshot" | "setLevel">;
  speech: SpeechSlot;
}

/** The set that is Dashi's voice (docs/voice.md, "The models"). */
const SPEAK = "speak";
const TENTH = 10;

export const volumeWords = (volume: Volume | null): string => (volume === null ? "No sound" : volume.muted ? "Muted" : `${Math.round(volume.level * 100)}%`);

/** A tenth up or down from the level, on the tenths. */
export const steppedLevel = (level: number, step: Step): number => Math.min(1, Math.max(0, Math.round(level * TENTH + step) / TENTH));

export class SoundPart implements Part {
  private readonly said = new Said();
  /** Center was pressed once on a voice that is here: the second removes it. */
  private removing = false;

  constructor(private readonly needs: SoundNeeds) {}

  subscribe = (listener: () => void): (() => void) => followAll(this.said, this.needs.outputs, this.needs.levels, this.needs.speech)(listener);

  async refresh(): Promise<void> {
    this.removing = false;
    this.said.clear();
    await this.needs.speech.current?.refresh();
  }

  lines(): readonly TvSetting[] {
    const volume = this.needs.levels.getSnapshot().output;
    const { outputs } = this.needs.outputs.getSnapshot();
    const output = outputs.find((each) => each.current);
    return [
      { id: "volume", name: "Volume", words: volumeWords(volume), acts: volume !== null },
      this.said.over(this.voiceLine()),
      { id: "sound", name: "Sound plays on", words: output?.label ?? "Nothing", acts: outputs.length > 1 },
    ];
  }

  step(id: string, step: Step): boolean {
    if (id === "volume") this.volume(step);
    else if (id === "voice") this.voice();
    else if (id === "sound") this.output(step);
    else return false;
    return true;
  }

  private voiceLine(): TvSetting {
    const view = this.needs.speech.current?.getSnapshot();
    const set = view?.sets.find((each) => each.id === SPEAK);
    const line = { id: "voice", name: "Dashi's voice" };
    if (!view || view.service !== "ready" || !set) return { ...line, words: view?.service === "missing" ? "Voice isn't running" : "Looking…", acts: false };
    const size = sizeWords(set.bytes);
    if (view.fetching?.sets.includes(SPEAK)) {
      const part = view.fetching.bytes > 0 ? ` · ${Math.round((view.fetching.received / view.fetching.bytes) * 100)}%` : "";
      return { ...line, words: `Getting it${part}`, note: "Center stops; it goes on from there", acts: true, asks: true };
    }
    if (set.installed) return { ...line, words: `On this TV · ${size}`, note: view.error ?? "Center twice removes it", acts: true, asks: true };
    return { ...line, words: `Not on this TV · ${size}`, note: view.error ?? "Center gets it, once, and keeps it here", acts: true, asks: true };
  }

  private voice(): void {
    const models = this.needs.speech.current;
    const set = models?.getSnapshot().sets.find((each) => each.id === SPEAK);
    if (!models || !set) return;
    if (models.getSnapshot().fetching?.sets.includes(SPEAK)) {
      void models.pause();
    } else if (!set.installed) {
      void models.fetch([SPEAK]);
    } else if (!this.removing) {
      this.removing = true;
      this.said.set("voice", `Center again removes ${sizeWords(set.bytes)}`);
    } else {
      this.removing = false;
      this.said.set("voice", null);
      void models.remove([SPEAK]);
    }
  }

  private volume(step: Step): void {
    const volume = this.needs.levels.getSnapshot().output;
    if (volume) void this.needs.levels.setLevel("output", steppedLevel(volume.level, step));
  }

  private output(step: Step): void {
    const { outputs } = this.needs.outputs.getSnapshot();
    const next = around(
      outputs,
      outputs.findIndex((output) => output.current),
      step,
    );
    if (next) void this.needs.outputs.choose(next.id);
  }
}
