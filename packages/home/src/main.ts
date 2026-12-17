/**
 * dashi-home: the service (dashi-home.service). It alone has the hub's token: systemd hands it the owner's file as a
 * credential, and what it shows is on its socket.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { HOME_SOCKET } from "./client.ts";
import { type Config, parseConfig } from "./config.ts";
import { Hub } from "./hub.ts";
import { serve } from "./server.ts";
import { mayAct, tilesOf } from "./tiles.ts";

const credentials = process.env.CREDENTIALS_DIRECTORY ?? "/etc/dashi";

function load(): Config {
  try {
    return parseConfig(readFileSync(join(credentials, "home.json"), "utf8"));
  } catch (error) {
    console.error(`dashi-home: /etc/dashi/home.json: ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  }
}

const config = load();
const server = serve(process.env.DASHI_HOME_SOCKET ?? HOME_SOCKET, (id) => {
  const shown = config.show[Number(id)];
  if (shown && mayAct(shown)) hub.act(shown.entity);
});
const hub = new Hub(config, {
  onChange: (online, states) => server.show({ online, tiles: tilesOf(config.show, states) }),
  log: (words) => console.log(`dashi-home: ${words}`),
});
hub.start();
process.on("SIGTERM", () => {
  hub.stop();
  server.stop();
  process.exit(0);
});
