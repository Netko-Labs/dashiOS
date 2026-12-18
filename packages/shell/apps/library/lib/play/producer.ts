/**
 * dashi-play as Library runs it (docs/play.md): one process a film, spoken to on its standard input and heard on its
 * standard output, its frames on a socket of its own that the window's `Embed` shows. It ends when told to stop, when
 * its input closes, and with Library, whichever comes first: a film never outlives the app that showed it.
 */

import { existsSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isRecord, maybe } from "@dashi/shape";
import { type PlayEvent, PlayEventShape, type PlayRequest, type Still, StillShape } from "./shapes.ts";

const INSTALLED = "/usr/libexec/dashi/dashi-play";
const BUILT = fileURLToPath(new URL("../../../../../../target/release/dashi-play", import.meta.url));

/** dashi-play: the one named (`DASHI_PLAY`), the installed one, or a checkout's own build. */
export const playProgram = (env: Record<string, string | undefined> = process.env, exists: (path: string) => boolean = existsSync): string =>
  env.DASHI_PLAY || (exists(INSTALLED) ? INSTALLED : BUILT);

/** A film being played. */
export interface Playing {
  /** The socket its frames come on. */
  socket: string;
  send: (request: PlayRequest) => void;
  /** Ends it; nothing more is heard from it. */
  stop: () => void;
}

/** Starts playing: `heard` gets each event, `gone` is told when it ends without having been stopped. */
export type Play = (heard: (event: PlayEvent) => void, gone: () => void) => Playing;

/** One line of dashi-play's output as an event; null for anything else, which is passed over. */
export function eventOf(line: string): PlayEvent | null {
  try {
    return maybe(PlayEventShape, JSON.parse(line));
  } catch {
    return null;
  }
}

/** `dashi-play still`'s line; null when it said nothing that reads. */
export function stillOf(line: string): Still | null {
  try {
    const value: unknown = JSON.parse(line);
    return isRecord(value) ? maybe(StillShape, value) : null;
  } catch {
    return null;
  }
}

let films = 0;

/** dashi-play itself: a new process and a new socket for each film. */
export function systemPlay(program: string = playProgram(), runtime: string = process.env.XDG_RUNTIME_DIR || "/tmp"): Play {
  return (heard, gone) => {
    films += 1;
    const socket = `${runtime}/dashi-play-${process.pid}-${films}.sock`;
    const child = Bun.spawn([program, "serve", "--embed", socket], { stdin: "pipe", stdout: "pipe", stderr: "inherit" });
    let stopped = false;
    // dashi-play removes its socket when it ends by itself; ended from here it may not get to.
    const tidy = (): void => rmSync(socket, { force: true });
    // Library gone by any road: the film goes too.
    const end = (): void => {
      child.kill();
      tidy();
    };
    process.on("exit", end);
    void (async () => {
      const decoder = new TextDecoder();
      let rest = "";
      for await (const chunk of child.stdout) {
        const lines = (rest + decoder.decode(chunk, { stream: true })).split("\n");
        rest = lines.pop() ?? "";
        for (const line of lines) {
          const event = eventOf(line);
          if (event && !stopped) heard(event);
        }
      }
      await child.exited;
      process.off("exit", end);
      tidy();
      if (!stopped) gone();
    })().catch(() => {
      if (!stopped) gone();
    });
    const write = (request: PlayRequest): void => {
      try {
        child.stdin.write(`${JSON.stringify(request)}\n`);
        child.stdin.flush();
      } catch {
        // It has gone: `gone` says so.
      }
    };
    return {
      socket,
      send: (request) => {
        if (!stopped) write(request);
      },
      stop: () => {
        if (stopped) return;
        write({ type: "stop" });
        stopped = true;
        try {
          child.stdin.end();
        } catch {
          // Already closed.
        }
      },
    };
  };
}

/** How long a still may take: a film on a slow disk, a long seek. */
export const STILL_TIMEOUT_MS = 30_000;

/** One frame of the film at `path` written to `out`, and what the film is; null when dashi-play did not say. */
export async function systemStill(path: string, out: string, width: number, program: string = playProgram()): Promise<Still | null> {
  try {
    const child = Bun.spawn([program, "still", path, "--out", out, "--width", String(width)], {
      stdin: "ignore",
      stdout: "pipe",
      stderr: "ignore",
      timeout: STILL_TIMEOUT_MS,
    });
    const said = await new Response(child.stdout).text();
    await child.exited;
    return stillOf(said.trim().split("\n").at(-1) ?? "");
  } catch {
    return null;
  }
}
