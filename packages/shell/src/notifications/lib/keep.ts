/**
 * The list kept across restarts (D1574): `$XDG_STATE_HOME/dashi/notifications.json` holds the history's last seven
 * days (at most `MAX_HISTORY`, the oldest pruned first) and the apps that have sent notifications, for Settings'
 * Apps group. What comes back is history only: its actions are dropped (no app could hear them under a new id),
 * and the store numbers it afresh (store.ts `restore`).
 */

import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { type Infer, int, lenientList, literal, maybe, obj, optional, str } from "@dashios/schema";
import { CloseReason, type HistoryEntry, type SeenApp } from "../types.ts";
import { MAX_HISTORY } from "./history.ts";

/** How long the list keeps a notification: seven days. */
export const KEEP_DAYS_MS = 7 * 86_400_000;
/** How many apps the file remembers. */
export const MAX_APPS = 128;

const Entry = obj(
  {
    appName: str({ max: 64 }),
    appIcon: str({ max: 512 }),
    summary: str({ max: 200 }),
    body: str({ max: 1000 }),
    urgency: literal("low", "normal", "critical"),
    imagePath: str({ max: 512 }),
    desktopEntry: str({ max: 512 }),
    category: str({ max: 512 }),
    time: int({ min: 0 }),
    closed: optional(int({ min: 0 })),
    quiet: optional(literal(true)),
  },
  { strict: false },
);
const App = obj({ key: str({ min: 1, max: 128 }), name: str({ max: 64 }), icon: str({ max: 512 }), last: int({ min: 0 }) });
const File = obj({ version: literal(1), history: lenientList(Entry, { max: MAX_HISTORY }), apps: lenientList(App, { max: MAX_APPS }) });

export interface Kept {
  history: HistoryEntry[];
  apps: SeenApp[];
}

/** Where the list is kept. */
export function keepPath(env: Record<string, string | undefined> = process.env): string {
  return join(env.XDG_STATE_HOME || join(env.HOME || homedir(), ".local", "state"), "dashi", "notifications.json");
}

/** Only what is younger than seven days, the newest `MAX_HISTORY`. */
export function prune<T extends { time: number }>(entries: readonly T[], now: number): T[] {
  return entries.filter((entry) => now - entry.time < KEEP_DAYS_MS).slice(-MAX_HISTORY);
}

const restored = ({ quiet, closed, ...entry }: Infer<typeof Entry>): HistoryEntry => ({
  ...entry,
  ...(quiet ? { quiet } : {}),
  id: 0,
  actions: [],
  expireTimeout: -1,
  transient: false,
  resident: false,
  revision: 0,
  sender: "",
  closed: { reason: CloseReason.undefined, time: closed ?? entry.time },
});

/** The kept list as the file holds it now, pruned; empty when there is none or it can't be read. */
export function readKept(text: string | null, now: number): Kept {
  let value: unknown = null;
  try {
    if (text) value = JSON.parse(text);
  } catch {}
  const file = maybe(File, value);
  return { history: prune(file?.history ?? [], now).map(restored), apps: (file?.apps ?? []).slice(0, MAX_APPS) };
}

/** What the file holds of the list: no actions, no ids, no live state. */
export function keptText(history: readonly HistoryEntry[], apps: readonly SeenApp[], now: number): string {
  const entries = prune(
    history.filter((entry) => !entry.transient),
    now,
  ).map(({ appName, appIcon, summary, body, urgency, imagePath, desktopEntry, category, time, closed, quiet }) => ({
    appName,
    appIcon,
    summary,
    body,
    urgency,
    imagePath,
    desktopEntry,
    category,
    time,
    ...(closed ? { closed: closed.time } : {}),
    ...(quiet ? { quiet } : {}),
  }));
  return `${JSON.stringify({ version: 1, history: entries, apps: apps.slice(0, MAX_APPS) })}\n`;
}

/** Reads the file; empty without one. */
export function loadKept(path: string, now: number): Kept {
  let text: string | null = null;
  try {
    text = readFileSync(path, "utf8");
  } catch {}
  return readKept(text, now);
}

/** Writes the file whole: a temporary file renamed over it, so a crash never leaves half of one. */
export function saveKept(path: string, text: string): void {
  try {
    mkdirSync(dirname(path), { recursive: true });
    const temporary = `${path}.${process.pid}.tmp`;
    writeFileSync(temporary, text, { mode: 0o600 });
    renameSync(temporary, path);
  } catch (error) {
    console.error("dashi-shell: could not keep the notifications:", error instanceof Error ? error.message : error);
  }
}
