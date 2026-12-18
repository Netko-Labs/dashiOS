/**
 * An app's say in what the remote's touch is for while it is in front (docs/tv/design.md, "Apps"; decisions.md
 * D1724). The shell goes by the app in front: a ring's steps in Dashi's own apps for a TV, a pointer in every other
 * (apps.ts). An app with screens of both kinds says which shows now: a browser's own screens take a ring, a web page
 * a pointer. It connects to `$XDG_RUNTIME_DIR/dashi-tv.sock` (the person's alone, 0600) and sends one line of JSON
 * each time that changes, `{"app": "<its windows' app id>", "touch": "pointer" | "steps"}`; the word holds while the
 * connection does, as dashi-remote's own socket has it (touch.ts).
 *
 * An app speaks only for itself: the kernel says who connected (SO_PEERCRED), and its word counts only while that
 * process, or one it started (an app's Metal host draws its window), has a window with that app id.
 */

import { chmodSync, existsSync, readFileSync, unlinkSync } from "node:fs";
import { type Infer, literal, obj, str } from "@dashi/shape";
import { parseStat, peerPid } from "../../agents/index.ts";
import type { CompositorWindow } from "../../compositor/index.ts";
import { LineBuffer } from "../../shared/io/index.ts";
import type { TouchUse } from "./touch.ts";

/** The socket's name in the session's runtime directory. */
export const APP_TOUCH_SOCKET = "dashi-tv.sock";
/** A line is a few dozen bytes; one this long is no word. */
export const MAX_LINE = 512;
/** Apps connected at once. */
export const MAX_SPEAKERS = 16;
/** Lines one connection may send in a second: a screen changes a few times a second at most. */
export const MAX_RATE = 20;
/** How far up from a window's process its app is looked for: the app, a launcher script, a sandbox. */
const MAX_UP = 6;

const WordShape = obj({ app: str({ min: 1, max: 255, safe: true }), touch: literal("pointer", "steps") });
export type AppWord = Infer<typeof WordShape>;

/** A line as an app sent it, or null when it is no word. */
export function parseWord(line: string): AppWord | null {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return null;
  }
  const parsed = WordShape.parse(value);
  return parsed.ok ? parsed.value : null;
}

/** A process's parent, from `/proc`; null when it is gone. */
function parentOf(pid: number): number | null {
  try {
    return parseStat(readFileSync(`/proc/${pid}/stat`, "utf8"))?.ppid ?? null;
  } catch {
    return null;
  }
}

/** Whether `pid` is the process `from`, or one that started it (its parent, and so on up). */
export function startedBy(pid: number, from: number, parent: (pid: number) => number | null = parentOf): boolean {
  let at: number | null = from;
  for (let up = 0; up <= MAX_UP && at !== null && at > 1; up += 1) {
    if (at === pid) return true;
    at = parent(at);
  }
  return false;
}

interface Speaker {
  pid: number;
  word: AppWord | null;
  /** When it last spoke: the latest word wins among an app's connections. */
  at: number;
  lines: LineBuffer;
  recent: number[];
}

type AppWindow = Pick<CompositorWindow, "appId" | "pid">;

export interface AppTouchNeeds {
  /** The socket's path; null with no runtime directory (nothing is served). */
  path: string | null;
  /** The apps' windows as last read. */
  windows: () => readonly AppWindow[];
  /** The connecting process from the socket's fd; null if it can't be told or isn't this person's. */
  peer?: (fd: number) => number | null;
  parent?: (pid: number) => number | null;
  now?: () => number;
}

export class AppTouch {
  private readonly speakers = new Set<Speaker>();
  private readonly listeners = new Set<() => void>();
  private readonly stop: () => void;
  private spoken = 0;

  constructor(private readonly needs: AppTouchNeeds) {
    this.stop = this.serve();
  }

  /** Told when an app says a word, or one that had said one goes. */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** What the app with these windows last said touch is for; undefined when it said nothing, or may not speak for them. */
  wordOf(appId: string | undefined): TouchUse | undefined {
    if (appId === undefined) return undefined;
    const pids = this.needs.windows().flatMap((window) => (window.appId === appId && window.pid !== null ? [window.pid] : []));
    const said = [...this.speakers]
      .filter((speaker) => speaker.word?.app === appId && pids.some((pid) => startedBy(speaker.pid, pid, this.needs.parent)))
      .sort((a, b) => b.at - a.at)[0];
    return said?.word?.touch;
  }

  close(): void {
    this.stop();
  }

  /** A connection opened by `pid`; null when there are too many. Its `receive` returns false when it must be ended. */
  connect(pid: number): { receive: (chunk: Uint8Array) => boolean; gone: () => void } | null {
    if (this.speakers.size >= MAX_SPEAKERS) return null;
    const speaker: Speaker = { pid, word: null, at: 0, lines: new LineBuffer(), recent: [] };
    this.speakers.add(speaker);
    return {
      receive: (chunk) => this.heard(speaker, chunk),
      gone: () => {
        this.speakers.delete(speaker);
        if (speaker.word) this.tell();
      },
    };
  }

  private heard(speaker: Speaker, chunk: Uint8Array): boolean {
    const lines = speaker.lines.push(chunk);
    if (speaker.lines.pending > MAX_LINE) return false;
    const now = (this.needs.now ?? Date.now)();
    for (const line of lines) {
      if (line.trim() === "") continue;
      speaker.recent = [...speaker.recent.filter((at) => now - at < 1000), now];
      const word = line.length > MAX_LINE || speaker.recent.length > MAX_RATE ? null : parseWord(line);
      // A line that is no word ends the connection, and what it had said goes with it.
      if (!word) return false;
      speaker.word = word;
      speaker.at = ++this.spoken;
      this.tell();
    }
    return true;
  }

  private tell(): void {
    for (const listener of this.listeners) listener();
  }

  private serve(): () => void {
    const { path, peer = peerPid } = this.needs;
    if (!path) return () => {};
    if (existsSync(path)) unlinkSync(path);
    type Held = { connection?: NonNullable<ReturnType<AppTouch["connect"]>> };
    const server = Bun.listen<Held>({
      unix: path,
      socket: {
        open: (socket) => {
          const pid = "fd" in socket && typeof socket.fd === "number" ? peer(socket.fd) : null;
          const connection = pid === null ? null : this.connect(pid);
          if (!connection) return socket.terminate();
          socket.data = { connection };
        },
        data: (socket, data) => {
          if (socket.data?.connection?.receive(data) === false) socket.terminate();
        },
        close: (socket) => socket.data?.connection?.gone(),
        error: () => {},
      },
    });
    chmodSync(path, 0o600);
    return () => {
      server.stop(true);
      if (existsSync(path)) unlinkSync(path);
    };
  }
}
