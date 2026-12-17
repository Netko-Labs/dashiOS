import type { HomeState } from "./client.ts";
import type { HomeTile } from "./protocol.ts";

/** The tiles to show. With the home not answering, what they last said may be false: they say that instead. */
export function tilesShown({ online, tiles }: HomeState): readonly HomeTile[] {
  return online ? tiles : tiles.map((tile) => ({ ...tile, words: "Not answering", on: false, acts: false }));
}
