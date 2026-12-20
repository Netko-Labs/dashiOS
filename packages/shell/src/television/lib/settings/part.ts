/**
 * A part of the TV's settings: the lines of one section, read from what it shows and changed by a key. The model
 * (model.ts) puts the parts in their sections and sends each key to the part whose line it was.
 */

import type { TvSetting } from "@dashi/ui/tv";

export type Step = 1 | -1;

export interface Part {
  lines(): readonly TvSetting[];
  /** A key on one of its lines; false: not one of its. */
  step(id: string, step: Step): boolean;
  subscribe(listener: () => void): () => void;
  /** The settings were opened: read again what isn't followed. */
  refresh?(): Promise<void>;
  close?(): void;
}

/** What a part follows: anything with a listener. */
export type Followed = { subscribe(listener: () => void): () => void };

/** One subscription to all of them. */
export function followAll(...sources: readonly Followed[]): Followed["subscribe"] {
  return (listener) => {
    const stops = sources.map((source) => source.subscribe(listener));
    return () => {
      for (const stop of stops) stop();
    };
  };
}

/** The one `step` away round the list. */
export const around = <T>(list: readonly T[], at: number, step: Step): T | undefined => list[(at + step + list.length) % list.length];

/** The one `step` away, stopping at either end. */
export const beside = <T>(list: readonly T[], at: number, step: Step): T | undefined => list[Math.max(0, Math.min(list.length - 1, at + step))];

export const onOff = (on: boolean): string => (on ? "On" : "Off");
export const capital = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);

/** What a line says while it waits, or why it didn't change, in place of its value; changes say so. */
export class Said {
  private readonly words = new Map<string, string>();
  private readonly listeners = new Set<() => void>();

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  over(line: TvSetting): TvSetting {
    const said = this.words.get(line.id);
    return said === undefined ? line : { ...line, words: said };
  }

  set(id: string, words: string | null): void {
    if (words === null) this.words.delete(id);
    else this.words.set(id, words);
    this.tell();
  }

  /** Something it covers changed: the lines are read again. */
  tell(): void {
    for (const listener of this.listeners) listener();
  }

  clear(): void {
    this.words.clear();
  }
}
