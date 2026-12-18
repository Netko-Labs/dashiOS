/**
 * Where each film was left (decisions.md D1722), in `$XDG_STATE_HOME/dashi/library.json`: seconds from the start, the
 * film's length, and when. A film is begun once it is `BEGUN_S` in and until `END_S` from its end: before that it
 * starts at the start, and after it is seen and forgotten. The file is the person's alone, and what it holds is read
 * as outside data: a file that doesn't read holds no places.
 */

import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { type Infer, maybe, num, obj, record } from "@dashi/shape";

/** Less in than this, a film was only glanced at; nearer its end than this, it was seen. */
export const BEGUN_S = 20;
export const END_S = 30;
/** A film taken up again starts this much before where it was left. */
export const REWIND_S = 5;
/** The films it remembers; the ones left longest ago go first. */
export const PLACES_KEPT = 300;

const PlaceShape = obj({ at: num({ min: 0 }), length: num({ min: 0 }), when: num() }, { strict: false });
export type Place = Infer<typeof PlaceShape>;
const PlacesShape = record(PlaceShape);

export const placesFile = (env: Record<string, string | undefined> = process.env, home: string = homedir()): string =>
  join(env.XDG_STATE_HOME || join(env.HOME || home, ".local", "state"), "dashi", "library.json");

/** The place worth keeping for a film `at` seconds into its `length`; null when it starts over next time. */
export const worthKeeping = (at: number, length: number | null): boolean => at >= BEGUN_S && (length === null || at < length - END_S);

export interface PlacesStore {
  read: () => string | null;
  write: (text: string) => void;
}

export const systemPlaces = (file: string = placesFile()): PlacesStore => ({
  read: () => {
    try {
      return readFileSync(file, "utf8");
    } catch {
      return null;
    }
  },
  write: (text) => {
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    const partial = `${file}.${process.pid}.part`;
    writeFileSync(partial, text, { mode: 0o600 });
    chmodSync(partial, 0o600);
    renameSync(partial, file);
  },
});

export class Places {
  private readonly places = new Map<string, Place>();

  constructor(private readonly store: PlacesStore) {
    const text = store.read();
    let held: unknown = {};
    try {
      held = text === null ? {} : JSON.parse(text);
    } catch {
      // A file that is no JSON holds no places.
    }
    for (const [path, place] of Object.entries(maybe(PlacesShape, held) ?? {})) this.places.set(path, place);
  }

  /** Where the film at `path` was left, if it was begun. */
  of(path: string): Place | null {
    return this.places.get(path) ?? null;
  }

  /** The film was left `at` seconds in: kept when it is begun, forgotten when it is barely started or seen. */
  left(path: string, at: number, length: number | null, now: number): void {
    const had = this.places.has(path);
    if (worthKeeping(at, length)) this.places.set(path, { at, length: length ?? 0, when: now });
    else if (had) this.places.delete(path);
    else return;
    this.save();
  }

  private save(): void {
    const kept = [...this.places].sort((a, b) => b[1].when - a[1].when).slice(0, PLACES_KEPT);
    try {
      this.store.write(`${JSON.stringify(Object.fromEntries(kept))}\n`);
    } catch (error) {
      console.error("dev.dashi.library: where the film was left couldn't be kept:", error);
    }
  }
}
