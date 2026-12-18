/**
 * What Library knows of each film before it is played: one frame for its tile and what it is (how long, whether it
 * can be played here), both from `dashi-play still` (docs/play.md), made the first time a tile asks and kept in
 * Library's cache by the file's path, time and size, so a changed film gets new ones. A film that can't be played
 * is not kept: that is asked again each time Library starts. A page asks only for the tiles it draws, the last asked
 * made first, a few at a time: decoding a frame is work.
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { Film } from "../../../src/shared/films/index.ts";
import { cacheFile, cacheKey, ensureCache } from "../../../src/shared/pictures/index.ts";
import { stillOf, systemStill } from "./play/producer.ts";
import type { Still } from "./play/shapes.ts";

/** How many are made at once, and how many may wait. */
export const STILLS_AT_ONCE = 2;
export const STILLS_WAITING = 30;
/** A tile's frame: as wide as a tile is drawn on a 4K screen. */
export const STILL_WIDTH = 656;

/** What is known of a film: its frame's file when there is one, and what dashi-play said of it. */
export interface Known {
  picture: string | null;
  still: Still;
}

export interface StillNeeds {
  /** Library's cache folder. */
  root: string;
  exists: (path: string) => boolean;
  read: (path: string) => string | null;
  write: (path: string, text: string) => void;
  /** Makes the frame at `out` and says what the film is; null when nothing was learnt. */
  make: (path: string, out: string) => Promise<Still | null>;
}

export const systemStills = (root: string): StillNeeds => ({
  root,
  exists: existsSync,
  read: (path) => {
    try {
      return readFileSync(path, "utf8");
    } catch {
      return null;
    }
  },
  write: (path, text) => {
    ensureCache(root);
    writeFileSync(path, text, { mode: 0o600 });
  },
  make: (path, out) => {
    ensureCache(root);
    return systemStill(path, out, STILL_WIDTH);
  },
});

export class Stills {
  /** By the film's key: null for one nothing could be learnt of, absent until it is known. */
  private readonly known = new Map<string, Known | null>();
  private readonly waiting: Array<{ film: Film; key: string }> = [];
  private readonly asked = new Set<string>();
  private making = 0;
  private version = 0;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly needs: StillNeeds) {}

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  /** Moves on when something is learnt of a film. */
  getVersion = (): number => this.version;

  private files(key: string): { picture: string; about: string } {
    return { picture: cacheFile(this.needs.root, key, "jpg"), about: cacheFile(this.needs.root, key, "json") };
  }

  /** What is already known of `film`, asking for nothing. */
  peek(film: Film): Known | null {
    return this.known.get(this.key(film)) ?? null;
  }

  private key(film: Film): string {
    return cacheKey({ path: film.path, mtimeMs: film.mtime, size: film.size }, `still:${STILL_WIDTH}`);
  }

  /** What is known of `film`; null while it is found out (the version moves when it is), or when it can't be. */
  get(film: Film): Known | null {
    const key = this.key(film);
    const known = this.known.get(key);
    if (known !== undefined) return known;
    const { picture, about } = this.files(key);
    const kept = this.needs.exists(about) ? stillOf(this.needs.read(about) ?? "") : null;
    // "Can't be played here" is true of this computer today, not of the film: a decoder installed since makes it
    // false, so it is asked again each time Library starts, and never read from the cache.
    if (kept?.playable) {
      const found = { picture: this.needs.exists(picture) ? picture : null, still: kept };
      this.known.set(key, found);
      return found;
    }
    if (this.asked.has(key)) return null;
    this.asked.add(key);
    this.waiting.push({ film, key });
    // The ones asked for longest ago are on a page left behind.
    const left = this.waiting.length > STILLS_WAITING ? this.waiting.shift() : undefined;
    if (left) this.asked.delete(left.key);
    this.pump();
    return null;
  }

  private pump(): void {
    while (this.making < STILLS_AT_ONCE) {
      const job = this.waiting.pop();
      if (!job) return;
      this.making += 1;
      void this.make(job.film, job.key)
        .catch(() => null)
        .then((found) => {
          this.known.set(job.key, found);
          this.asked.delete(job.key);
          this.making -= 1;
          this.version += 1;
          for (const listener of this.listeners) listener();
          this.pump();
        });
    }
  }

  private async make(film: Film, key: string): Promise<Known | null> {
    const { picture, about } = this.files(key);
    const still = await this.needs.make(film.path, picture);
    if (!still) return null;
    if (still.playable) this.needs.write(about, `${JSON.stringify(still)}\n`);
    return { picture: still.written && this.needs.exists(picture) ? picture : null, still };
  }
}
