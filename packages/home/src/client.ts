/** The login screen's end of dashi-home's socket: what the home shows now, and a tile to act on. */

import { type HomeTile, lineReader, PICTURE, parseLine } from "./protocol.ts";

export const HOME_SOCKET = "/run/dashi-home/home.sock";
/** The wait before asking for the socket again: the service may start later, or not be there at all. */
const RETRY_MS = 5_000;

export interface HomeState {
  online: boolean;
  tiles: readonly HomeTile[];
}
const NOTHING: HomeState = { online: false, tiles: [] };

export interface Home {
  subscribe(listener: () => void): () => void;
  get(): HomeState;
  act(id: string): void;
  stop(): void;
}

export function connectHome(path: string = HOME_SOCKET): Home {
  const listeners = new Set<() => void>();
  let state = NOTHING;
  let write: ((line: string) => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  let end = (): void => {};
  const put = (next: HomeState): void => {
    if (next === state) return;
    state = next;
    for (const listener of listeners) listener();
  };
  const again = (): void => {
    write = null;
    put(NOTHING);
    if (!stopped && timer === null) timer = setTimeout(open, RETRY_MS);
  };
  function open(): void {
    timer = null;
    const read = lineReader();
    Bun.connect({
      unix: path,
      socket: {
        open(socket) {
          end = () => socket.end();
          write = (line) => void socket.write(line);
          if (stopped) socket.end();
        },
        data(socket, chunk) {
          const lines = read(chunk.toString());
          if (lines === null) return void socket.end();
          const picture = PICTURE.parse(parseLine(lines.at(-1) ?? ""));
          if (picture.ok) put(picture.value);
        },
        close: again,
        error: () => {},
      },
    }).catch(again);
  }
  open();
  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    get: () => state,
    act: (id) => write?.(`${JSON.stringify({ act: id })}\n`),
    stop: () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      end();
    },
  };
}
