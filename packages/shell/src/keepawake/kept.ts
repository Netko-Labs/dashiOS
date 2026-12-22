/**
 * Keep Awake's on-state, kept for the login session (decisions.md D1490): a
 * shell that restarts (a reload, a crash, the session restarting it) finds it
 * on as it was, until the same time, or until the person turns it off. The
 * file is the session's (shared/session-state), so a reboot or a new login
 * starts with it off as designed. settings.json keeps only the choices (the length, the lid, the
 * limit, the bar).
 *
 * What it waited for can't always be waited for again: an agent's run is a
 * connection that ended with the old shell, and Helium's downloads are not
 * known until the extension answers. Those come back as an hour from the
 * restart (`restoredUntil`), and the log says so.
 */

import { type Infer, int, list, literal, nullable, num, obj, str, tagged } from "@dashios/schema";
import { SessionFile, sessionFile } from "../shared/session-state/index.ts";
import type { KeepAwakeBy, KeepAwakeUntil } from "./types.ts";

/** A run or download that can't be followed after a restart keeps it on this long from then. */
export const RESTORED_FALLBACK_MS = 3_600_000;

const RunShape = obj({ id: str({ max: 200 }), name: str({ max: 200 }), where: nullable(str({ max: 200 })) });

const UntilShape = tagged("kind", {
  off: obj({}),
  time: obj({ at: num(), length: literal("hour", "two-hours", "minutes") }),
  runs: obj({ runs: list(RunShape, { max: 64 }) }),
  downloads: obj({ ids: list(str({ max: 64 }), { max: 64 }) }),
});

const ByShape = tagged("kind", {
  person: obj({}),
  agent: obj({ id: int(), name: str({ max: 200 }) }),
});

const KeptShape = obj({ version: literal(1), until: UntilShape, by: ByShape });

/** What is kept: what ends it and who turned it on. */
export interface Kept {
  until: KeepAwakeUntil;
  by: KeepAwakeBy;
}

/** The shape gives Keep Awake's own types (checked here, so the two can't drift). */
const fromFile = (kept: Infer<typeof KeptShape>): Kept => ({ until: kept.until, by: kept.by });

/** The session's file, or null without a runtime directory (nothing is kept then). */
export function keptFile(env: Readonly<Record<string, string | undefined>>): string | null {
  return sessionFile(env, "dashi-keep-awake");
}

/** The kept state in a file's text; null when there is none or it doesn't parse. */
export function parseKept(text: string): Kept | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  const parsed = KeptShape.parse(value);
  return parsed.ok ? fromFile(parsed.value) : null;
}

/** What it waits for after a restart at `now`; null: it would have ended already, so it stays off. */
export function restoredUntil(until: KeepAwakeUntil, now: number): KeepAwakeUntil | null {
  if (until.kind === "off") return until;
  if (until.kind === "time") return until.at > now ? until : null;
  return { kind: "time", at: now + RESTORED_FALLBACK_MS, length: "hour" };
}

/** The file, read and written; a failure is said once and Keep Awake goes on in memory. */
export class KeptStore {
  private readonly file: SessionFile;

  constructor(path: string) {
    this.file = new SessionFile(path, "Keep Awake's state");
  }

  read(): Kept | null {
    const text = this.file.read();
    return text === null ? null : parseKept(text);
  }

  /** Keep this, or forget it (off). */
  write(kept: Kept | null): void {
    this.file.write(kept ? `${JSON.stringify({ version: 1, until: kept.until, by: kept.by })}\n` : null);
  }
}
