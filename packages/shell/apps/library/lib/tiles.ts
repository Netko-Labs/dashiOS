/** The films as their tiles stand (model.ts): the ones begun first, the one left last before the others, then the rest by name. */

import type { Film } from "../../../src/shared/films/index.ts";
import type { Places } from "./places.ts";
import type { FilmTile } from "./types.ts";

export function filmTiles(films: readonly Film[], places: Pick<Places, "of">): FilmTile[] {
  const tiles = films.map((film) => ({ film, place: places.of(film.path) }));
  const begun = tiles.filter((tile) => tile.place !== null).sort((a, b) => (b.place?.when ?? 0) - (a.place?.when ?? 0));
  const rest = tiles.filter((tile) => tile.place === null);
  return [...begun, ...rest].map(({ film, place }) => ({ film, left: place && place.length > 0 ? { at: place.at, length: place.length } : null }));
}
