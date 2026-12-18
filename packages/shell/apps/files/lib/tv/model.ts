/**
 * Files on a TV (docs/tv/design.md, "Apps"; decisions.md D1717): the Places, then the folder chosen as a grid, worked
 * with the remote's directions, Center and Back. The listing is the desktop's store; this keeps where the ring is, on
 * this page and on the ones above it, so Back returns to the tile it left from.
 */

import { gridMove, TV_GRID, type TvKey } from "@dashi/ui/tv";
import { pathSegments, sameLocation } from "../../../../src/shared/file-browser/location.ts";
import type { FilesStore } from "../../../../src/shared/file-browser/store.ts";
import type { FileItem } from "../../../../src/shared/files/index.ts";
import { type TvPlace, tvPlaces } from "./places.ts";

export type TvFilesStore = Pick<FilesStore, "env" | "subscribe" | "getSnapshot" | "visible" | "go" | "goUp" | "activate">;

export interface TvFilesView {
  /** The Places, or a folder. */
  scene: "places" | "folder";
  title: string;
  /** What the folder is in, from its place down; "Places" for a place itself. */
  where: string;
  places: readonly TvPlace[];
  items: readonly FileItem[];
  /** The tile with the ring. */
  at: number;
  /** What the page says in place of tiles: an empty folder, one that can't be read. */
  note: string | null;
  /** What the store last said (a file that couldn't be opened), in place of the hint. */
  notice: string | null;
}

export class TvFiles {
  /** The ring on this page. */
  private at = 0;
  /** The ring on each page above this one, the Places' first; empty on the Places. */
  private trail: number[] = [];
  private shown: TvFilesView;
  private readonly listeners = new Set<() => void>();
  private readonly stop: () => void;

  /**
   * `inFolder`: Files was opened on a folder (a path on its command line), and starts there. `show`: what shows a file
   * in place of its desktop app, saying whether it took it (a picture goes to Photos, decisions.md D1720).
   */
  constructor(
    private readonly store: TvFilesStore,
    private readonly leave: () => void,
    inFolder = false,
    private readonly show: (item: FileItem) => boolean = () => false,
  ) {
    if (inFolder) this.trail = [0];
    this.shown = this.view();
    this.stop = store.subscribe(() => this.changed());
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getSnapshot = (): TvFilesView => this.shown;

  close(): void {
    this.stop();
  }

  key(key: TvKey): void {
    if (key.kind === "move") this.at = gridMove(this.at, key.direction, this.count(), TV_GRID.columns);
    // A button kept down says it once: Back held would otherwise leave every folder, and the app.
    else if (key.kind === "choose" && !key.held) this.choose(this.at);
    else if (key.kind === "back" && !key.held) this.back();
    this.changed();
  }

  /** The tile at `index` chosen: a place or a folder is gone into, a file opens in its app. */
  choose(index: number): void {
    if (this.trail.length === 0) {
      const place = this.shown.places[index];
      if (!place) return;
      this.trail = [index];
      this.at = 0;
      this.store.go(place.location);
    } else {
      const item = this.shown.items[index];
      if (!item) return;
      if (item.kind === "folder") {
        this.trail.push(index);
        this.at = 0;
      } else this.at = index;
      if (item.kind === "folder" || !this.show(item)) this.store.activate(item);
    }
    this.changed();
  }

  /** Up a folder, then to the Places, then out of Files, which stays as it is. */
  private back(): void {
    const from = this.trail.pop();
    if (from === undefined) return this.leave();
    this.at = from;
    if (this.trail.length > 0) this.store.goUp();
  }

  private count(): number {
    return this.trail.length === 0 ? this.shown.places.length : this.shown.items.length;
  }

  private changed(): void {
    this.shown = this.view();
    for (const listener of this.listeners) listener();
  }

  private view(): TvFilesView {
    const state = this.store.getSnapshot();
    const { env } = this.store;
    const places = tvPlaces(env, state.volumes);
    const notice = state.notice?.text ?? null;
    if (this.trail.length === 0) {
      return { scene: "places", title: "Files", where: "Places", places, items: [], at: Math.min(this.at, places.length - 1), note: null, notice };
    }
    // While a folder is read the last one's items are still the store's: they are not this folder's.
    const listed = !state.loading && sameLocation(state.listed, state.location);
    const items = listed ? this.store.visible() : [];
    const segments = pathSegments(state.location, env.home, env.trash.files);
    const above = segments.slice(0, -1).map((segment) => segment.name);
    const note = !listed ? "" : (state.error ?? (items.length === 0 ? "Nothing in this folder" : null));
    return {
      scene: "folder",
      title: segments.at(-1)?.name ?? "Files",
      // What the folder is in; a place itself is in the Places.
      where: segments.length > 1 ? above.join("  ›  ") : "Places",
      places,
      items,
      at: Math.max(0, Math.min(this.at, items.length - 1)),
      note,
      notice,
    };
  }
}
