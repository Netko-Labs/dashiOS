/**
 * The pictures in Photos' tiles: each a small upright copy of its file (copies.ts), made the first time it is asked
 * for and kept. A page asks only for the tiles it draws, the last asked made first, a few at a time, so an album of
 * thousands is never read whole and the row just come to is not behind the ones passed on the way. One that can't be
 * made (a camera's raw file) is known not to have one, and its tile wears its name.
 */

import { FORMATS, sniff } from "../../../src/shared/files/kinds.ts";
import { type CopyNeeds, copyFile, type Stamped } from "./copies.ts";

/** How many are made at once, and how many may wait: the tiles of the pages passed since are let go and asked for again if seen. */
export const TILES_AT_ONCE = 3;
export const TILES_WAITING = 45;

export class Tiles {
  /** A picture's copy by where it is kept: null for one that can't be made, absent until it is known. */
  private readonly known = new Map<string, string | null>();
  private readonly waiting: Array<{ picture: Stamped; out: string }> = [];
  /** The copies waiting or being made. */
  private readonly asked = new Set<string>();
  private making = 0;
  private version = 0;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly needs: CopyNeeds) {}

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  /** Moves on when a tile's picture lands. */
  getVersion = (): number => this.version;

  /** The file a tile draws `picture` from; null while it is made (the version moves when it is), or when it can't be. */
  get(picture: Stamped): string | null {
    const out = copyFile(this.needs.root, "tile", picture);
    const known = this.known.get(out);
    if (known !== undefined) return known;
    if (this.needs.exists(out)) {
      this.known.set(out, out);
      return out;
    }
    if (!this.needs.make) {
      this.known.set(out, null);
      return null;
    }
    if (this.asked.has(out)) return null;
    this.asked.add(out);
    this.waiting.push({ picture, out });
    // The ones asked for longest ago are on a page left behind.
    const left = this.waiting.length > TILES_WAITING ? this.waiting.shift() : undefined;
    if (left) this.asked.delete(left.out);
    this.pump();
    return null;
  }

  private pump(): void {
    while (this.making < TILES_AT_ONCE) {
      const job = this.waiting.pop();
      if (!job) return;
      this.making += 1;
      void this.make(job.picture, job.out)
        .catch(() => false)
        .then((made) => {
          this.known.set(job.out, made ? job.out : null);
          this.asked.delete(job.out);
          this.making -= 1;
          this.version += 1;
          for (const listener of this.listeners) listener();
          this.pump();
        });
    }
  }

  private async make(picture: Stamped, out: string): Promise<boolean> {
    const format = sniff(await this.needs.head(picture.path));
    if (format === null || FORMATS[format].kind !== "image" || !this.needs.make) return false;
    return this.needs.make("tile", format, picture.path, out);
  }
}
