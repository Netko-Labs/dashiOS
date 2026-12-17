/**
 * What goes over dashi-home's socket: newline JSON. The service sends the whole picture whenever it changes; a client
 * may name one tile to act on. There is no other request: a client can't ask what else the home has.
 */

import { bool, type Infer, list, literal, obj, str } from "@dashi/shape";

const KINDS = ["light", "plug", "scene", "climate", "weather", "door", "lock", "motion", "sensor"] as const;

const TILE = obj({
  /** Stable while the service runs: its place in the owner's list, never the hub's own name for it. */
  id: str(),
  kind: literal(...KINDS),
  name: str(),
  /** In words, for the tile's second line: "On · 60 %", "Locked", "21° · Heating". */
  words: str(),
  /** On, open or unlocked: what a glance should catch. */
  on: bool(),
  /** It can be worked from here. */
  acts: bool(),
});
export type HomeTile = Infer<typeof TILE>;
export type HomeKind = HomeTile["kind"];

/** The service's only message. Not `online`: the hub isn't answering, and the tiles say what was last known. */
export const PICTURE = obj({ online: bool(), tiles: list(TILE) });
export type Picture = Infer<typeof PICTURE>;

/** A client's only message. */
export const ACT = obj({ act: str() });

/** A line longer than this is nobody's we know. */
export const MAX_LINE = 64 * 1024;

/** Whole lines out of chunks as they come; `null` once a line is longer than any of ours. */
export function lineReader(): (chunk: string) => string[] | null {
  let rest = "";
  return (chunk) => {
    const lines = (rest + chunk).split("\n");
    rest = lines.pop() ?? "";
    return rest.length > MAX_LINE ? null : lines.filter((line) => line !== "");
  };
}

/** A line as JSON, or undefined when it is none: the shapes refuse that. */
export function parseLine(line: string): unknown {
  try {
    return JSON.parse(line);
  } catch {
    return undefined;
  }
}
