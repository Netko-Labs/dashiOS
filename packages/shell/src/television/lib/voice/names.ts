/**
 * Finding what a name heard means among the names a TV has (commands.ts): an app's, a film's. Heard words are never
 * spelled as a file is ("cloud ferry" for `Cloud.Ferry.2024.1080p.mkv`), so both are made plain and compared by their
 * letter pairs, and a name that holds every word heard wins over one that only sounds alike.
 */

import { flatWords } from "../../../shared/spoken/index.ts";

/** A film's or an app's name as words: dots, dashes and underscores are spaces, and a year or a picture's size is no word. */
export function plainName(name: string): string {
  const words = flatWords(name.replace(/[._-]+/g, " ")).split(" ");
  const kept = words.filter((word) => !/^(?:(?:19|20)\d\d|\d{3,4}p|4k|uhd|hdr|x26[45]|h26[45]|hevc|av1|bluray|webrip|web|dl)$/.test(word));
  return (kept.length > 0 ? kept : words).join(" ");
}

const pairs = (text: string): string[] => {
  const squeezed = text.replace(/\s+/g, " ");
  return Array.from({ length: Math.max(0, squeezed.length - 1) }, (_, index) => squeezed.slice(index, index + 2));
};

/** How alike two names are, 0 to 1: the letter pairs they share (Dice's measure). */
export function likeness(a: string, b: string): number {
  if (a === b) return 1;
  const left = pairs(a);
  const right = pairs(b);
  if (left.length === 0 || right.length === 0) return 0;
  const counts = new Map<string, number>();
  for (const pair of right) counts.set(pair, (counts.get(pair) ?? 0) + 1);
  let shared = 0;
  for (const pair of left) {
    const count = counts.get(pair) ?? 0;
    if (count > 0) {
      shared += 1;
      counts.set(pair, count - 1);
    }
  }
  return (2 * shared) / (left.length + right.length);
}

/** Below this a name is not the one meant: "Cloud Fairy" is Cloud Ferry (0.7), "Calendar" is not "Camera" (0.17). */
export const ALIKE = 0.6;

/** The thing whose name is the one heard: the same, then one holding every word heard, then the most alike above `ALIKE`. */
export function bestNamed<T>(heard: string, things: readonly T[], nameOf: (thing: T) => string): T | null {
  const wanted = plainName(heard);
  if (wanted === "") return null;
  const named = things.map((thing) => ({ thing, name: plainName(nameOf(thing)) }));
  const same = named.find((each) => each.name === wanted);
  if (same) return same.thing;
  const words = wanted.split(" ");
  const holding = named.filter((each) => words.every((word) => each.name.split(" ").includes(word)));
  if (holding.length > 0) return holding.reduce((best, each) => (each.name.length < best.name.length ? each : best)).thing;
  let best: { thing: T; score: number } | null = null;
  for (const each of named) {
    const score = likeness(wanted, each.name);
    if (score >= ALIKE && score > (best?.score ?? 0)) best = { thing: each.thing, score };
  }
  return best?.thing ?? null;
}
