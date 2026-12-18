/**
 * The film on the session bus, as an MPRIS player (decisions.md D1729). While a film is on the screen Library owns
 * `org.mpris.MediaPlayer2.dev.dashi.library`, so the remote's Play, a media key the shell sends to a player on the
 * bus (src/system/lib/media.ts), pauses and plays it as Center does. The name is Library's only while the film is
 * seen: a film left, or behind the home, is no player anyone can start. Without a bus Library goes on without it.
 */

import { DBusConnection, type ExportedObject, type InterfaceSpec, NameFlags, releaseName, requestName, Variant } from "../../../src/shared/dbus/index.ts";
import type { FilmShown, LibraryView, MediaAsk } from "./types.ts";

export const MPRIS_NAME = "org.mpris.MediaPlayer2.dev.dashi.library";
export const MPRIS_PATH = "/org/mpris/MediaPlayer2";
export const MPRIS_ROOT = "org.mpris.MediaPlayer2";
export const MPRIS_PLAYER = "org.mpris.MediaPlayer2.Player";
/** The one track there is: the film that is open. */
const TRACK = "/dev/dashi/library/film";
const MICRO = 1_000_000;
/** A place that moved by more than this between two readings was moved to, not played to (`Seeked`). */
const JUMP_S = 2;

/** Library's films, as this needs them (model.ts's `TvLibrary`). */
export interface FilmSource {
  subscribe(listener: () => void): () => void;
  getSnapshot(): LibraryView;
  media(ask: MediaAsk): void;
}

/** The bus, as this needs it (`sessionBus`; tests hand in their own). */
export interface FilmBus {
  serve(path: string, interfaces: readonly InterfaceSpec[]): ExportedObject;
  /** Takes the name; false when another program has it. */
  own(name: string): Promise<boolean>;
  release(name: string): Promise<void>;
}

/** The session bus itself, on a connection of Library's own. */
export async function sessionBus(): Promise<FilmBus> {
  const connection = await DBusConnection.connect();
  return {
    serve: (path, interfaces) => connection.export(path, interfaces),
    own: async (name) => {
      const result = await requestName(connection, name, NameFlags.doNotQueue);
      return result === "primary" || result === "already-owner";
    },
    release: (name) => releaseName(connection, name),
  };
}

/** An `x` argument (microseconds) as seconds; null for anything else. */
function seconds(value: unknown): number | null {
  const micro = typeof value === "bigint" ? Number(value) : value;
  return typeof micro === "number" && Number.isFinite(micro) ? micro / MICRO : null;
}

/** How a film stands, in MPRIS's three words: one that is being read is about to play. */
export function statusOf(film: FilmShown | null): "Playing" | "Paused" | "Stopped" {
  if (film?.state === "playing" || film?.state === "loading") return "Playing";
  return film?.state === "paused" ? "Paused" : "Stopped";
}

function metadata(film: FilmShown | null): Map<string, Variant> {
  const about = new Map<string, Variant>();
  if (!film) return about;
  about.set("mpris:trackid", new Variant("o", TRACK));
  about.set("xesam:title", new Variant("s", film.film.name));
  if (film.length !== null) about.set("mpris:length", new Variant("x", Math.round(film.length * MICRO)));
  return about;
}

const fixed = (type: string, value: unknown): { type: string; get: () => unknown } => ({ type, get: () => value });

/** The two interfaces of a player: `film` is the film now, `ask` what a method asks of it. */
export function mprisInterfaces(film: () => FilmShown | null, ask: (ask: MediaAsk) => void): InterfaceSpec[] {
  const to = (place: number | null): void => {
    const length = film()?.length ?? null;
    // A place outside the film is not gone to (the specification's rule for SetPosition).
    if (place !== null && place >= 0 && (length === null || place <= length)) ask({ to: place });
  };
  const nothing = { handler: () => {} };
  return [
    {
      name: MPRIS_ROOT,
      methods: { Raise: nothing, Quit: nothing },
      properties: {
        CanQuit: fixed("b", false),
        CanRaise: fixed("b", false),
        HasTrackList: fixed("b", false),
        Identity: fixed("s", "Library"),
        DesktopEntry: fixed("s", "dev.dashi.library"),
        SupportedUriSchemes: fixed("as", []),
        SupportedMimeTypes: fixed("as", []),
      },
    },
    {
      name: MPRIS_PLAYER,
      methods: {
        Next: nothing,
        Previous: nothing,
        Play: { handler: () => ask("play") },
        Pause: { handler: () => ask("pause") },
        PlayPause: { handler: () => ask("toggle") },
        Stop: { handler: () => ask("stop") },
        Seek: { in: "x", handler: ([by]) => to(film() && seconds(by) !== null ? (film()?.at ?? 0) + (seconds(by) ?? 0) : null) },
        SetPosition: { in: "ox", handler: ([track, place]) => to(track === TRACK ? seconds(place) : null) },
        OpenUri: { in: "s", handler: () => {} },
      },
      signals: { Seeked: "x" },
      properties: {
        PlaybackStatus: { type: "s", get: () => statusOf(film()) },
        Metadata: { type: "a{sv}", get: () => metadata(film()) },
        Position: { type: "x", get: () => Math.round((film()?.at ?? 0) * MICRO) },
        Rate: fixed("d", 1),
        MinimumRate: fixed("d", 1),
        MaximumRate: fixed("d", 1),
        Volume: fixed("d", 1),
        CanGoNext: fixed("b", false),
        CanGoPrevious: fixed("b", false),
        CanPlay: fixed("b", true),
        CanPause: fixed("b", true),
        CanSeek: fixed("b", true),
        CanControl: fixed("b", true),
      },
    },
  ];
}

/** Keeps the film on the bus while it is on the screen. */
export class FilmOnBus {
  private visible = true;
  private wanted = false;
  private owned = false;
  private bus: FilmBus | null = null;
  private object: ExportedObject | null = null;
  private failed = false;
  private work: Promise<void> = Promise.resolve();
  private was: { status: string; title: string | null; length: number | null; at: number } | null = null;
  private readonly stop: () => void;

  constructor(
    private readonly source: FilmSource,
    private readonly connect: () => Promise<FilmBus> = sessionBus,
    private readonly said: (line: string) => void = () => {},
  ) {
    this.stop = source.subscribe(() => this.follow());
    this.follow();
  }

  /** The window left the screen, or is seen again. */
  seen(visible: boolean): void {
    this.visible = visible;
    this.follow();
  }

  /** Library is closing: the name goes. */
  close(): void {
    this.stop();
    this.want(false);
  }

  /** What was asked for has been done (tests wait on it). */
  settled(): Promise<void> {
    return this.work;
  }

  /** The film that is a player now: one that is open, has a picture, and is seen. */
  private film(): FilmShown | null {
    const shown = this.source.getSnapshot().shown;
    return this.visible && shown && shown.socket !== null ? shown : null;
  }

  private follow(): void {
    const film = this.film();
    this.want(film !== null);
    const now = film ? { status: statusOf(film), title: film.film.name, length: film.length, at: film.at } : null;
    const was = this.was;
    this.was = now;
    if (!now || !was || !this.owned) return;
    const changed = [...(now.status === was.status ? [] : ["PlaybackStatus"]), ...(now.title === was.title && now.length === was.length ? [] : ["Metadata"])];
    this.tell(() => {
      if (changed.length > 0) this.object?.propertiesChanged(MPRIS_PLAYER, changed);
      if (now.at < was.at || now.at - was.at > JUMP_S) this.object?.emit(MPRIS_PLAYER, "Seeked", Math.round(now.at * MICRO));
    });
  }

  private want(wanted: boolean): void {
    if (wanted === this.wanted || this.failed) return;
    this.wanted = wanted;
    this.work = this.work.then(() => this.settle()).catch((error: unknown) => this.fail(error));
  }

  /** Makes the bus as it is wanted now: asked for one after another, so a film opened and left at once ends left. */
  private async settle(): Promise<void> {
    if (this.wanted === this.owned) return;
    if (!this.wanted) {
      this.owned = false;
      await this.bus?.release(MPRIS_NAME);
      return;
    }
    this.bus ??= await this.connect();
    this.object ??= this.bus.serve(
      MPRIS_PATH,
      mprisInterfaces(
        () => this.film(),
        (ask) => this.source.media(ask),
      ),
    );
    this.owned = await this.bus.own(MPRIS_NAME);
    if (!this.owned) this.said(`${MPRIS_NAME} is another program's: the remote's Play won't reach a film`);
  }

  private tell(signal: () => void): void {
    try {
      signal();
    } catch (error) {
      this.fail(error);
    }
  }

  /** The bus can't be had, or went: said once, and Library goes on without it. */
  private fail(error: unknown): void {
    if (this.failed) return;
    this.failed = true;
    this.owned = false;
    this.said(`the film is not on the bus (the remote's Play won't reach it): ${error instanceof Error ? error.message : String(error)}`);
  }
}
