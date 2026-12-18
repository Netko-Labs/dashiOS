/**
 * What plays is quieter while the voice band is up on a TV, and as it was after (decisions.md D1734): each app's
 * stream that plays (a film in Library through dashi-play, a page in Toasti) is turned down to `DUCKED` of its level
 * with PipeWire's own `wpctl`, by its node, and back to its own level when the band goes. Not MPRIS's `Volume`: Library
 * has none to set, and a page's player may not either; PipeWire has every app's. A stream that started meanwhile was
 * never turned down, and one that went is passed by.
 */

import { parseGraph, type Stream } from "../../../sound/index.ts";
import type { Run } from "../../../system/index.ts";

/** How loud what plays is while Dashi listens and speaks, of its own level (the sliders' level, as `wpctl` reads it). */
export const DUCKED = 0.3;

/** A stream to turn down: an app's own that plays now, with sound to lower, and not Dashi's voice. */
const ducks = (stream: Stream): boolean =>
  stream.direction === "play" && !stream.internal && stream.running && !stream.muted && stream.level > 0.01 && !/dashi-voice/i.test(stream.appName ?? "");

const setVolume = (id: number, level: number): string[] => ["wpctl", "set-volume", "-l", "1.0", String(id), level.toFixed(2)];

export class Duck {
  /** The streams turned down, by node, at the levels they had. */
  private down: Map<number, number> | null = null;
  /** One change at a time: up waits for down's commands. */
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly run: Run) {}

  /** Turns down what plays now; nothing when it already is. */
  lower(): Promise<void> {
    return this.inTurn(async () => {
      if (this.down) return;
      const streams = await this.streams();
      this.down = new Map(streams.filter(ducks).map((stream) => [stream.id, stream.level]));
      for (const [id, level] of this.down) await this.run(setVolume(id, level * DUCKED));
    });
  }

  /** What was turned down, back to its own level. */
  restore(): Promise<void> {
    return this.inTurn(async () => {
      const down = this.down;
      this.down = null;
      for (const [id, level] of down ?? []) await this.run(setVolume(id, level));
    });
  }

  private inTurn(work: () => Promise<void>): Promise<void> {
    const next = this.queue.then(work);
    this.queue = next.catch(() => {});
    return next;
  }

  private async streams(): Promise<Stream[]> {
    const dump = await this.run(["pw-dump", "--no-colors"]);
    if (dump === null) return [];
    try {
      const objects: unknown = JSON.parse(dump);
      return Array.isArray(objects) ? parseGraph(objects).streams : [];
    } catch {
      return [];
    }
  }
}
