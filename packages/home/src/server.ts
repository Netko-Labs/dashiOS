/** The socket the TV's screens read (protocol.ts): the picture on connecting and at each change; a tile to act on. */

import { chmodSync, rmSync } from "node:fs";
import type { Socket } from "bun";
import { ACT, lineReader, type Picture, parseLine } from "./protocol.ts";

interface Client {
  read: (chunk: string) => string[] | null;
}

export interface Server {
  show(picture: Picture): void;
  stop(): void;
}

export function serve(path: string, onAct: (id: string) => void): Server {
  rmSync(path, { force: true });
  let last = "";
  const clients = new Set<Socket<Client>>();
  const listener = Bun.listen<Client>({
    unix: path,
    socket: {
      open(socket) {
        socket.data = { read: lineReader() };
        clients.add(socket);
        if (last !== "") socket.write(last);
      },
      data(socket, chunk) {
        const lines = socket.data.read(chunk.toString());
        if (lines === null) return void socket.end();
        for (const line of lines) {
          const asked = ACT.parse(parseLine(line));
          if (asked.ok) onAct(asked.value.act);
        }
      },
      close: (socket) => void clients.delete(socket),
      error: (socket) => void clients.delete(socket),
    },
  });
  // Anyone with an account here may connect: the login screen's user, and whoever has signed in (decisions.md D1710).
  chmodSync(path, 0o666);
  return {
    show(picture) {
      const line = `${JSON.stringify(picture)}\n`;
      if (line === last) return;
      last = line;
      for (const client of clients) client.write(line);
    },
    stop: () => listener.stop(true),
  };
}
