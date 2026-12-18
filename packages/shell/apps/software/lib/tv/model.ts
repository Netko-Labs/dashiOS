/**
 * Packages on a TV (docs/tv/design.md, "Apps"; decisions.md D1718): the shelves, then a shelf as a grid of apps, then
 * an app on a page of its own with its buttons, worked with the remote's directions, Center and Back. The store,
 * the queue and the catalog are the desktop window's; this keeps where the ring is on each page, so Back returns to
 * the tile it left from, and asks in the page what the desktop asks in a sheet.
 */

import {
  gridMove,
  rowMove,
  TV_GRID,
  TV_TYPING_START,
  type TvChoice,
  type TvKey,
  type TvTypingState,
  type TvTypingStep,
  typingPress,
  typingStep,
} from "@dashi/ui/tv";
import type { Answer, AppDetails, AppSummary, Flathub } from "../../../../src/shared/software/index.ts";
import { appState, queueLine } from "../model.ts";
import type { SoftwareState, SoftwareStore } from "../store.ts";
import { askReasons } from "../trust-words.ts";
import { appPage, type TvAppPage } from "./app-page.ts";
import { type Ask, answersOf, askWords } from "./asks.ts";
import { type Loaded, Loads } from "./loads.ts";
import { categoryTiles, installedTiles, listKey, placeName, shelves, summaryTiles, type TvPlace, type TvTile, updateCount, updateTiles } from "./places.ts";

/** How many of a shelf's apps are asked for: six rows. */
const SHELF_APPS = 30;

export type TvStore = Pick<
  SoftwareStore,
  "subscribe" | "getSnapshot" | "install" | "remove" | "updateApp" | "updateSystem" | "cancel" | "open" | "dismissFailure"
>;

export interface TvPackagesDeps {
  store: TvStore;
  catalog: Pick<Flathub, "collection" | "category" | "details" | "search">;
  /** Dashi's own picks, with what the catalog adds to them. */
  recommended: () => Promise<Answer<AppSummary[]>>;
  restart: () => void;
  /** Back from the shelves: out of Packages, which keeps running. */
  leave: () => void;
}

export type TvScene =
  | { kind: "grid"; tiles: readonly TvTile[]; at: number; note: string | null }
  | { kind: "app"; page: TvAppPage; at: number }
  | { kind: "typing"; typing: TvTypingState }
  | { kind: "ask"; question: string; lines: readonly string[]; buttons: readonly TvChoice[]; at: number };

export interface TvPackagesView {
  title: string;
  /** What this page is in. */
  where: string;
  /** The bottom line: what the buttons do here, or the change that is running. */
  hint: string;
  scene: TvScene;
}

const HINTS = {
  shelves: "Center opens  ·  Back goes to the home screen",
  grid: "Center opens  ·  Back goes up",
  app: "Center chooses  ·  Back goes up",
  typing: "Center types  ·  Back erases, then goes up",
  ask: "Center chooses  ·  Back cancels",
  told: "Center or Back goes back to the page",
} as const;

const NOTES = {
  offline: "You’re offline. This shelf comes back when you’re online.",
  failed: "Flathub isn’t responding. Go back and try again in a minute.",
  found: "Nothing on Flathub by those words",
  installed: "Nothing from Flathub is installed yet",
  checking: "Checking for updates…",
  updated: "Everything is up to date",
} as const;

interface Step {
  place: TvPlace;
  /** The ring on that page: a tile, or one of an app's buttons. */
  at: number;
}

export class TvPackages {
  /** The pages gone through, the shelves first; the last is the one showing. */
  private trail: Step[] = [{ place: { kind: "shelves" }, at: 0 }];
  private ask: { ask: Ask; at: number } | null = null;
  /** What is typed on Search, and where the ring is among its keys: kept while Packages runs. */
  private typing: TvTypingState = TV_TYPING_START;
  private shown: TvPackagesView;
  private readonly lists: Loads<AppSummary[]>;
  private readonly details: Loads<AppDetails>;
  private readonly listeners = new Set<() => void>();
  private readonly stop: () => void;

  constructor(private readonly deps: TvPackagesDeps) {
    this.lists = new Loads(() => this.changed());
    this.details = new Loads(() => this.changed());
    this.shown = this.view();
    this.stop = deps.store.subscribe(() => this.changed());
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getSnapshot = (): TvPackagesView => this.shown;

  close(): void {
    this.stop();
  }

  key(key: TvKey): void {
    const { scene } = this.shown;
    // A button kept down says it once: Back held would otherwise leave every page, and the app.
    const once = (key.kind === "choose" || key.kind === "back") && !key.held;
    if (scene.kind === "ask") {
      if (key.kind === "move" && this.ask) this.ask.at = rowMove(scene.at, key.direction, scene.buttons.length);
      else if (once) this.answer(key.kind === "choose" ? (scene.buttons[scene.at]?.id ?? "cancel") : "cancel");
    } else if (scene.kind === "typing") this.typed(typingStep(this.typing, key));
    else if (key.kind === "move") {
      this.here.at =
        scene.kind === "grid"
          ? gridMove(scene.at, key.direction, scene.tiles.length, TV_GRID.columns)
          : rowMove(scene.at, key.direction, scene.page.buttons.length);
    } else if (once && key.kind === "choose") this.choose(scene.at);
    else if (once) this.back();
    this.changed();
  }

  /** The tile or the button at `index` chosen (the ring's, or the one a pointer pressed). */
  choose(index: number): void {
    const { scene } = this.shown;
    if (scene.kind === "ask") this.answer(scene.buttons[index]?.id ?? "cancel");
    else if (scene.kind === "app") this.press(scene.page, scene.page.buttons[index]?.id);
    else if (scene.kind === "grid") this.open(scene.tiles[index], index);
    this.changed();
  }

  /** A pointer on one of Search's keys. */
  pressKey(row: number, column: number): void {
    if (this.shown.scene.kind === "typing") this.typed(typingPress(this.typing, row, column));
    this.changed();
  }

  /** What a key did on Search: the words typed, then what they find, or Back out of it. */
  private typed(step: TvTypingStep): void {
    this.typing = step.state;
    if (step.leaves) return this.back();
    if (!step.submits) return;
    const place: TvPlace = { kind: "found", query: this.typing.text.trim() };
    this.trail.push({ place, at: 0 });
    this.load(place);
  }

  private get here(): Step {
    return this.trail[this.trail.length - 1] ?? { place: { kind: "shelves" }, at: 0 };
  }

  private open(tile: TvTile | undefined, index: number): void {
    if (!tile) return;
    this.here.at = index;
    if (tile.kind === "do") return this.act(tile.act);
    const place: TvPlace = tile.kind === "app" ? { kind: "app", app: tile.app } : tile.place;
    this.trail.push({ place, at: 0 });
    this.load(place);
  }

  /** Asks the catalog for what `place` shows, once. */
  private load(place: TvPlace): void {
    const { catalog, recommended } = this.deps;
    const key = listKey(place);
    if (place.kind === "app") void this.details.ask(place.app.id, () => catalog.details(place.app.id));
    else if (place.kind === "recommended" && key) void this.lists.ask(key, recommended);
    else if (place.kind === "collection" && key) void this.lists.ask(key, () => catalog.collection(place.id, 1, SHELF_APPS).then(appsOf));
    else if (place.kind === "found" && key) void this.lists.ask(key, () => catalog.search(place.query, 1, SHELF_APPS).then(appsOf));
    else if (place.kind === "category" && key) void this.lists.ask(key, () => catalog.category(place.id, 1, SHELF_APPS).then(appsOf));
  }

  private act(act: "update-apps" | "update-system" | "restart"): void {
    const state = this.deps.store.getSnapshot();
    if (act === "update-apps")
      for (const installation of new Set((state.appUpdates ?? []).map((update) => update.installation))) this.deps.store.updateApp(installation);
    else if (act === "restart") this.ask = { ask: { kind: "restart" }, at: 0 };
    else this.ask = { ask: { kind: "system", count: state.system?.updates.length ?? 0, restart: (state.system?.restartCauses.length ?? 0) > 0 }, at: 0 };
  }

  /** One of an app's buttons. */
  private press(page: TvAppPage, button: string | undefined): void {
    const { store } = this.deps;
    const { id, name } = page.app;
    const state = this.stateOf(id);
    if (button === "get") void this.get(id, name);
    else if (button === "stop" && state.kind === "busy") store.cancel(state.operation.key);
    else if (state.kind !== "open" && state.kind !== "update") return;
    else if (button === "open") store.open(id);
    else if (button === "update") store.updateApp(state.installed.installation, { id, name });
    else if (button === "remove") this.ask = { ask: { kind: "remove", app: state.installed }, at: 0 };
  }

  /** Gets an app: at once, or after saying why it asks first, when it reaches far (as the desktop's Get… does). */
  private async get(id: string, name: string): Promise<void> {
    const details = await this.details.ask(id, () => this.deps.catalog.details(id));
    const reasons = details ? askReasons(details) : [];
    if (reasons.length === 0) return this.deps.store.install(id, name);
    this.ask = { ask: { kind: "get", id, name, reasons }, at: 0 };
    this.changed();
  }

  private answer(button: string): void {
    const { store, restart } = this.deps;
    if (store.getSnapshot().failure !== null) return store.dismissFailure();
    const asked = this.ask?.ask;
    this.ask = null;
    if (button !== "yes" || !asked) return;
    if (asked.kind === "remove") store.remove(asked.app);
    else if (asked.kind === "get") store.install(asked.id, asked.name);
    else if (asked.kind === "system") store.updateSystem();
    else restart();
  }

  /** Up a page, to the tile it was opened from; from the shelves, out of Packages, which stays as it is. */
  private back(): void {
    if (this.trail.length === 1) return this.deps.leave();
    this.trail.pop();
  }

  private stateOf(id: string): ReturnType<typeof appState> {
    const state = this.deps.store.getSnapshot();
    return appState(id, state.installed ?? [], state.appUpdates ?? [], state.operations);
  }

  private changed(): void {
    this.shown = this.view();
    for (const listener of [...this.listeners]) listener();
  }

  private view(): TvPackagesView {
    const state = this.deps.store.getSnapshot();
    const { place } = this.here;
    const above = this.trail.slice(0, -1).map((step) => placeName(step.place));
    const head = { title: placeName(place), where: above.length === 0 ? "Apps from Flathub" : above.join("  ›  ") };
    const asked = state.failure
      ? { question: state.failure.title, lines: [state.failure.message], buttons: [{ id: "cancel", words: "OK" }], at: 0 }
      : this.ask
        ? { ...askWords(this.ask.ask), buttons: answersOf(this.ask.ask), at: this.ask.at }
        : null;
    if (asked) return { ...head, hint: state.failure ? HINTS.told : HINTS.ask, scene: { kind: "ask", ...asked } };
    const running = queueLine(state.operations);
    if (place.kind === "app") {
      const page = appPage(place.app, this.details.get(place.app.id), this.stateOf(place.app.id));
      return { ...head, hint: HINTS.app, scene: { kind: "app", page, at: Math.min(this.here.at, page.buttons.length - 1) } };
    }
    if (place.kind === "search") return { ...head, hint: HINTS.typing, scene: { kind: "typing", typing: this.typing } };
    const { tiles, note } = this.grid(place, state);
    const at = Math.max(0, Math.min(this.here.at, tiles.length - 1));
    return { ...head, hint: running ?? HINTS[place.kind === "shelves" ? "shelves" : "grid"], scene: { kind: "grid", tiles, at, note } };
  }

  /** A place's tiles, or what it says in their place. */
  private grid(place: TvPlace, state: SoftwareState): { tiles: readonly TvTile[]; note: string | null } {
    if (place.kind === "shelves") return { tiles: shelves(updateCount(state)), note: null };
    if (place.kind === "categories") return { tiles: categoryTiles(), note: null };
    if (place.kind === "installed") return said(installedTiles(state.installed ?? []), state.installed === null ? "" : NOTES.installed);
    if (place.kind === "updates") return said(updateTiles(state), state.checking || state.appUpdates === null ? NOTES.checking : NOTES.updated);
    const loaded: Loaded<AppSummary[]> = this.lists.get(listKey(place) ?? "");
    if (loaded.status === "ready") return said(summaryTiles(loaded.value), place.kind === "found" ? NOTES.found : "Nothing here yet");
    return { tiles: [], note: loaded.status === "loading" ? "" : loaded.offline ? NOTES.offline : NOTES.failed };
  }
}

const appsOf = (answer: Answer<{ apps: AppSummary[] }>): Answer<AppSummary[]> => ({ value: answer.value.apps, stale: answer.stale });

/** The tiles, or `empty` when there are none. */
const said = (tiles: readonly TvTile[], empty: string): { tiles: readonly TvTile[]; note: string | null } => ({ tiles, note: tiles.length > 0 ? null : empty });
