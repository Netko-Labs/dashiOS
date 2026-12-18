/**
 * Library on a TV (docs/tv/design.md, "Apps"; decisions.md D1722): the films, and one film on the whole screen,
 * worked with the remote's directions, Center and Back. It keeps where the ring is, runs dashi-play for the film
 * chosen (docs/play.md) and follows what it says, remembers where a film was left, and keeps the screen on while one
 * plays. The film itself is another process's: this holds only its state.
 */

import { gridMove, rowMove, TV_PICTURES, TvFootLine, type TvKey } from "@dashi/ui/tv";
import type { Film } from "../../../src/shared/films/index.ts";
import { type MenuRow, menuRows } from "./menu.ts";
import { REWIND_S } from "./places.ts";
import type { PlayEvent, PlayState } from "./play/shapes.ts";
import { filmTiles } from "./tiles.ts";
import type { FilmShown, FilmTile, LibraryNeeds, LibraryView, MediaAsk, Open } from "./types.ts";
import { clockTime } from "./words.ts";

/** A step left or right in a film. */
export const STEP_S = 10;
/** Where a film is left is written this often while it plays, so a power cut loses little. */
export const KEEP_MS = 10_000;

export class TvLibrary {
  private films: readonly Film[] = [];
  private at = 0;
  private reading = true;
  private open: Open | null = null;
  private reads = 0;
  private readonly line = new TvFootLine(() => this.changed());
  private shown: LibraryView;
  private readonly listeners = new Set<() => void>();

  /** `alone`: a film to play at once (Files opens one so); Back or its end then ends Library. */
  constructor(
    private readonly needs: LibraryNeeds,
    private readonly alone: Film | null = null,
    private readonly locale?: string,
  ) {
    if (alone) this.play(alone);
    else void this.read();
    this.shown = this.view();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getSnapshot = (): LibraryView => this.shown;

  /** Library is closing: the film ends, its place kept. */
  close(): void {
    this.end();
    this.line.hide();
  }

  key(key: TvKey): void {
    if (this.open) this.filmKey(this.open, key);
    else if (key.kind === "move") this.at = gridMove(this.at, key.direction, this.tiles().length, TV_PICTURES.columns);
    // A button kept down says it once: Back held would otherwise leave Library, and a film just opened.
    else if (key.kind === "choose" && !key.held) this.choose(this.at);
    else if (key.kind === "back" && !key.held) this.needs.leave();
    this.changed();
  }

  /** The tile at `index` chosen: its film plays, from where it was left. */
  choose(index: number): void {
    const tile = this.tiles()[index];
    if (!tile) return;
    this.at = index;
    this.play(tile.film);
    this.changed();
  }

  /** The window left the screen, or is seen again: a film nobody sees waits, and the films are read again. */
  seen(visible: boolean): void {
    if (!visible && this.open?.state === "playing") this.open.playing?.send({ type: "pause" });
    if (!visible) this.needs.awake(false);
    else if (!this.open) void this.read();
    this.changed();
  }

  /** The film asked from outside its keys (the bus: mpris.ts), whatever is open over it; Stop leaves it as Back does. */
  media(ask: MediaAsk): void {
    const open = this.open;
    if (!open) return;
    if (ask === "stop") this.back(open, open.note === null);
    else if (open.note === null) this.ask(open, ask);
    this.changed();
  }

  private play(film: Film): void {
    const about = this.needs.about(film);
    const open: Open = {
      film,
      playing: null,
      state: "loading",
      at: 0,
      length: about?.length ?? null,
      tracks: null,
      menu: null,
      note: null,
      notice: null,
      kept: 0,
      dropped: 0,
    };
    this.open = open;
    // What is known not to play says so at once, and no decoder is started for it.
    if (about && !about.playable) {
      open.state = "stopped";
      open.note = about.needs
        ? `“${film.name}” can’t be played here: this TV has no ${about.needs}`
        : `“${film.name}” can’t be played: it is no film this TV can read`;
      return;
    }
    const left = this.needs.places.of(film.path);
    open.at = left ? Math.max(0, left.at - REWIND_S) : 0;
    open.playing = this.needs.play(
      (event) => this.heard(open, event),
      () => this.gone(open),
    );
    open.playing.send({ type: "open", path: film.path, at: open.at });
    this.line.show();
  }

  private heard(open: Open, event: PlayEvent): void {
    if (this.open !== open) return;
    if (event.type === "state") this.stateIs(open, event.state);
    else if (event.type === "position") {
      open.at = event.at;
      open.length = event.length ?? open.length;
      open.dropped = event.dropped;
      if (open.state === "playing" && this.needs.now() - open.kept >= KEEP_MS) this.keep(open);
    } else if (event.type === "tracks") open.tracks = event;
    else if (event.type === "error") {
      if (event.kind === "sound") open.notice = "No sound: this TV can’t play this film’s";
      else this.failed(open, event.words);
    }
    this.changed();
  }

  private stateIs(open: Open, state: PlayState): void {
    // After an error the film is stopped: what is said stays.
    if (state === "stopped") return;
    const was = open.state;
    open.state = state;
    if (state === "ended") {
      // Seen to its end: next time it starts at the start.
      this.needs.places.left(open.film.path, 0, open.length, this.needs.now());
      return this.back(open, false);
    }
    this.needs.awake(state === "playing");
    if (state === "paused") this.keep(open);
    if (state !== was) this.line.show();
  }

  private failed(open: Open, words: string): void {
    open.playing?.stop();
    open.playing = null;
    open.state = "stopped";
    open.menu = null;
    open.note = words;
    this.needs.awake(false);
  }

  /** dashi-play ended without being told to. */
  private gone(open: Open): void {
    if (this.open !== open || open.note !== null) return;
    this.keep(open);
    this.failed(open, "The film stopped");
    this.changed();
  }

  private keep(open: Open): void {
    open.kept = this.needs.now();
    if (open.playing) this.needs.places.left(open.film.path, open.at, open.length, open.kept);
  }

  private filmKey(open: Open, key: TvKey): void {
    if (key.kind === "back") {
      if (key.held) return;
      if (open.menu !== null) open.menu = null;
      else this.back(open, true);
      return;
    }
    // What can't be played: any press of Center closes what is said.
    if (open.note !== null) {
      if (key.kind === "choose" && !key.held) this.back(open, false);
      return;
    }
    const rows = this.rows(open);
    if (open.menu !== null) return this.menuKey(open, rows, key);
    if (key.kind === "choose") {
      if (!key.held) this.ask(open, "toggle");
    } else if (key.kind === "move" && (key.direction === "left" || key.direction === "right"))
      this.ask(open, { to: open.at + (key.direction === "left" ? -STEP_S : STEP_S) });
    else if (key.kind === "move") open.menu = 0;
    this.line.show();
  }

  /** Play, pause, or a place in the film: Center's and the steps' work, and the bus's (`media`). */
  private ask(open: Open, ask: Exclude<MediaAsk, "stop">): void {
    if (typeof ask === "object") {
      // From where the last step asked for, so steps made faster than the film finds its place still add up.
      open.at = Math.max(0, Math.min(ask.to, open.length ?? Number.POSITIVE_INFINITY));
      open.playing?.send({ type: "seek", to: open.at });
    } else if (open.state !== "loading") open.playing?.send({ type: ask === "toggle" ? (open.state === "playing" ? "pause" : "play") : ask });
    this.line.show();
  }

  private menuKey(open: Open, rows: readonly MenuRow[], key: TvKey): void {
    const at = open.menu ?? 0;
    if (key.kind === "move" && (key.direction === "up" || key.direction === "down"))
      open.menu = rowMove(at, key.direction === "up" ? "left" : "right", rows.length);
    else if (key.kind === "choose" && !key.held) {
      const row = rows[at];
      if (row) open.playing?.send(row.asks);
      if (row?.asks.type === "seek") open.at = row.asks.to;
      open.menu = null;
      this.line.show();
    }
  }

  private rows(open: Open): MenuRow[] {
    return menuRows(open.tracks, this.locale);
  }

  /** The film ends: its place is kept (`keep`), and the films are back with the ring on it; alone, Library is done. */
  private back(open: Open, keep: boolean): void {
    if (keep) this.keep(open);
    this.end();
    if (this.alone) return this.needs.leave();
    void this.read(open.film.path);
  }

  private end(): void {
    const open = this.open;
    open?.playing?.stop();
    // One line a film in the log: how far it got, and the pictures left out on the way (docs/play.md).
    if (open?.playing)
      this.needs.said?.(
        `“${open.film.name}” left at ${clockTime(open.at)} of ${clockTime(open.length ?? 0)}, ${open.dropped} ${open.dropped === 1 ? "picture" : "pictures"} dropped`,
      );
    if (open) this.needs.awake(false);
    this.open = null;
    this.line.hide();
  }

  /** `ring`: the film the ring goes to, wherever it now stands; else the one it was on. */
  private async read(ring?: string): Promise<void> {
    const read = ++this.reads;
    const was = ring ?? this.tiles()[this.at]?.film.path;
    const films = await this.needs.films().catch((): Film[] => []);
    if (read !== this.reads) return;
    this.films = films;
    this.reading = false;
    const tiles = this.tiles();
    const kept = tiles.findIndex((tile) => tile.film.path === was);
    this.at = kept >= 0 ? kept : Math.max(0, Math.min(this.at, tiles.length - 1));
    this.changed();
  }

  private tiles(): FilmTile[] {
    return filmTiles(this.films, this.needs.places);
  }

  private changed(): void {
    this.shown = this.view();
    for (const listener of this.listeners) listener();
  }

  private film(open: Open): FilmShown {
    const rows = open.menu === null ? null : this.rows(open);
    return {
      film: open.film,
      socket: open.playing?.socket ?? null,
      state: open.state,
      at: open.at,
      length: open.length,
      // A film that stands shows its line until it plays again.
      lineShown: open.note === null && (this.line.shown || open.state !== "playing" || open.menu !== null),
      menu: rows && open.menu !== null ? { rows, at: Math.min(open.menu, rows.length - 1) } : null,
      note: open.note,
      notice: open.notice,
    };
  }

  private view(): LibraryView {
    const tiles = this.tiles();
    return {
      scene: this.open ? "film" : "films",
      tiles,
      at: Math.max(0, Math.min(this.at, tiles.length - 1)),
      reading: this.reading,
      shown: this.open ? this.film(this.open) : null,
    };
  }
}
