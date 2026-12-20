/**
 * dashi-home-configure: the owner's file changed from a TV, as root, through polkit (decisions.md D1761). `status`
 * prints what the file says without its token (anyone at the screen may ask); `set` reads a change on stdin, writes
 * the file (root's alone, 0600) and restarts dashi-home; `entities` lists what in the house a tile can be made of,
 * asking the hub with the token it keeps. The token is never printed, nor any error that could hold it.
 */

import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { must } from "@dashi/shape";
import { parseConfig } from "../config.ts";
import { CHANGE, type Change, edited, entitiesOf, statusOf } from "../edit.ts";

const FOLDER = process.env.DASHI_HOME_FOLDER ?? "/etc/dashi";
const FILE = `${FOLDER}/home.json`;
/** How long the hub has to list its entities. */
const HUB_MS = 8000;

const read = (): string | null => {
  try {
    return readFileSync(FILE, "utf8");
  } catch {
    return null;
  }
};

function fail(words: string): never {
  console.error(`dashi-home-configure: ${words}`);
  process.exit(1);
}

async function set(): Promise<void> {
  let change: Change;
  try {
    change = must(CHANGE, JSON.parse(await Bun.stdin.text()), "the change");
  } catch {
    fail("the change isn't one this knows");
  }
  let text: string;
  try {
    text = edited(read(), change);
  } catch (error) {
    fail(error instanceof Error ? error.message : "that isn't a home Dashi can show");
  }
  mkdirSync(FOLDER, { recursive: true, mode: 0o755 });
  const fresh = `${FILE}.new`;
  writeFileSync(fresh, text, { mode: 0o600 });
  chmodSync(fresh, 0o600);
  renameSync(fresh, FILE);
  // The service reads the file once, as it starts.
  if (!process.env.DASHI_HOME_FOLDER) await Bun.spawn(["systemctl", "restart", "dashi-home.service"], { stdout: "ignore", stderr: "ignore" }).exited;
  console.log(JSON.stringify(statusOf(text)));
}

async function entities(): Promise<void> {
  const text = read();
  if (text === null) fail("the hub isn't set up");
  let config: ReturnType<typeof parseConfig>;
  try {
    config = parseConfig(text);
  } catch {
    fail("the file isn't one the home can read");
  }
  try {
    const reply = await fetch(new URL("api/states", config.url.endsWith("/") ? config.url : `${config.url}/`), {
      headers: { authorization: `Bearer ${config.token}` },
      signal: AbortSignal.timeout(HUB_MS),
    });
    if (!reply.ok) fail(reply.status === 401 ? "the hub refused the token" : `the hub answered ${reply.status}`);
    console.log(JSON.stringify(entitiesOf(await reply.json())));
  } catch {
    fail("the hub didn't answer");
  }
}

const command = process.argv[2];
if (command === "status") console.log(JSON.stringify(statusOf(read())));
else if (command === "set") await set();
else if (command === "entities") await entities();
else fail("status, set or entities");
