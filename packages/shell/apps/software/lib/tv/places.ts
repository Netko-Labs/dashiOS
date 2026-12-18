/**
 * Packages on a TV, as places (docs/tv/design.md, "Apps"; decisions.md D1718): the shelves first, then a shelf's apps,
 * then an app. What each place is called, and the tiles of the ones that are lists Dashi keeps itself. Pure.
 */

import { SEARCH } from "@dashi/ui";
import { type AppSummary, CATEGORIES, type CategoryId, type Collection, type InstalledApp } from "../../../../src/shared/software/index.ts";
import { APPS, CATEGORY_GLYPHS, INSTALLED, NEW, POPULAR, RESTART, REVIEWED, TRENDING, UPDATES } from "../glyphs.ts";
import type { SoftwareState } from "../store.ts";

/** What a tile says of an app before its page is read. */
export interface TvAppRef {
  id: string;
  name: string;
  summary: string;
  /** The catalog's icon, an address; null for one only this machine knows. */
  icon: string | null;
}

export type TvPlace =
  | { kind: "shelves" }
  | { kind: "recommended" }
  | { kind: "collection"; id: Collection }
  | { kind: "categories" }
  | { kind: "category"; id: CategoryId }
  | { kind: "installed" }
  | { kind: "updates" }
  /** The keys, then what Flathub found for the words typed. */
  | { kind: "search" }
  | { kind: "found"; query: string }
  | { kind: "app"; app: TvAppRef };

/** What a tile that is no place does: every app's update, the system's, the restart that finishes one. */
export type TvDo = "update-apps" | "update-system" | "restart";

export type TvTile =
  | { kind: "place"; id: string; name: string; glyph: string; place: TvPlace }
  | { kind: "app"; id: string; name: string; app: TvAppRef }
  | { kind: "do"; id: string; name: string; glyph: string; act: TvDo };

const COLLECTIONS: Readonly<Record<Collection, string>> = {
  trending: "Trending",
  popular: "Popular",
  "recently-added": "New",
  "recently-updated": "Recently updated",
};

const categoryName = (id: CategoryId): string => CATEGORIES.find((category) => category.id === id)?.label ?? id;

export function placeName(place: TvPlace): string {
  switch (place.kind) {
    case "shelves":
      return "Packages";
    case "recommended":
      return "Recommended";
    case "collection":
      return COLLECTIONS[place.id];
    case "categories":
      return "Categories";
    case "category":
      return categoryName(place.id);
    case "installed":
      return "Installed";
    case "updates":
      return "Updates";
    case "search":
      return "Search";
    case "found":
      return `“${place.query}”`;
    case "app":
      return place.app.name;
  }
}

/** The name a place's list is kept under, for the ones the catalog is asked for; null for the rest. */
export function listKey(place: TvPlace): string | null {
  if (place.kind === "recommended") return "recommended";
  if (place.kind === "found") return `search:${place.query}`;
  return place.kind === "collection" || place.kind === "category" ? `${place.kind}:${place.id}` : null;
}

const shelf = (place: TvPlace, glyph: string, name = placeName(place)): TvTile => ({ kind: "place", id: listKey(place) ?? place.kind, name, glyph, place });

/** The first page: what to look through, what is here, and the keys to look for a name with. `updates`: how many wait. */
export function shelves(updates: number): TvTile[] {
  return [
    shelf({ kind: "recommended" }, REVIEWED),
    shelf({ kind: "collection", id: "trending" }, TRENDING),
    shelf({ kind: "collection", id: "popular" }, POPULAR),
    shelf({ kind: "collection", id: "recently-added" }, NEW),
    shelf({ kind: "categories" }, APPS),
    shelf({ kind: "installed" }, INSTALLED),
    shelf({ kind: "updates" }, UPDATES, updates > 0 ? `Updates · ${updates}` : "Updates"),
    shelf({ kind: "search" }, SEARCH),
  ];
}

export const categoryTiles = (): TvTile[] => CATEGORIES.map(({ id }) => shelf({ kind: "category", id }, CATEGORY_GLYPHS[id] ?? APPS));

export const appTile = (app: TvAppRef): TvTile => ({ kind: "app", id: app.id, name: app.name, app });

export const summaryTiles = (apps: readonly AppSummary[]): TvTile[] => apps.map(({ id, name, summary, icon }) => appTile({ id, name, summary, icon }));

const installedRef = (app: Pick<InstalledApp, "id" | "name"> & { summary?: string }): TvAppRef => ({
  id: app.id,
  name: app.name,
  summary: app.summary ?? "",
  icon: null,
});

/** What is installed, by name. */
export const installedTiles = (installed: readonly InstalledApp[]): TvTile[] =>
  [...installed].sort((a, b) => a.name.localeCompare(b.name)).map((app) => appTile(installedRef(app)));

/** How many updates wait: each app's, and the system's as one. */
export const updateCount = (state: Pick<SoftwareState, "appUpdates" | "system">): number =>
  (state.appUpdates?.length ?? 0) + ((state.system?.updates.length ?? 0) > 0 ? 1 : 0);

/** Updates: every app's at once where there are several, each app's, the system's, and the restart that finishes one. */
export function updateTiles(state: Pick<SoftwareState, "appUpdates" | "system" | "installed" | "restartNeeded">): TvTile[] {
  const apps = state.appUpdates ?? [];
  const packages = state.system?.updates.length ?? 0;
  const summaryOf = (id: string): string => state.installed?.find((app) => app.id === id)?.summary ?? "";
  return [
    ...(apps.length > 1 ? [{ kind: "do", id: "update-apps", name: "Update all apps", glyph: UPDATES, act: "update-apps" } satisfies TvTile] : []),
    ...apps.map((update) => appTile(installedRef({ ...update, summary: summaryOf(update.id) }))),
    ...(packages > 0 ? [{ kind: "do", id: "update-system", name: `System · ${packages}`, glyph: UPDATES, act: "update-system" } satisfies TvTile] : []),
    ...(state.restartNeeded ? [{ kind: "do", id: "restart", name: "Restart to finish", glyph: RESTART, act: "restart" } satisfies TvTile] : []),
  ];
}
