/**
 * State the shell keeps for one login session, so a shell that restarts (a
 * reload, a crash, the session restarting it) finds it again: a small file in
 * `$XDG_RUNTIME_DIR`, which logout and every boot wipe, named for
 * `$XDG_SESSION_ID` so a runtime directory another session shares never hands
 * it over (decisions.md D1490). Keep Awake's on-state and the apps' holds use
 * it; settings.json is for what the person chose, not for this.
 */

import { readFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { writeTextAtomic } from "../fs/index.ts";

/** The session's file for `stem` (`dashi-keep-awake`), or null without a runtime directory: nothing is kept then. */
export function sessionFile(env: Readonly<Record<string, string | undefined>>, stem: string): string | null {
  const runtime = env.XDG_RUNTIME_DIR;
  if (!runtime) return null;
  const session = env.XDG_SESSION_ID;
  return join(runtime, session && /^[A-Za-z0-9_-]{1,32}$/.test(session) ? `${stem}-${session}.json` : `${stem}.json`);
}

const codeOf = (error: unknown): unknown => (typeof error === "object" && error !== null && "code" in error ? error.code : undefined);

/** One such file: read once at start, written when it changes, removed when there is nothing to keep. */
export class SessionFile {
  private last: string | null = null;
  private complained = false;

  constructor(
    private readonly path: string,
    /** Said once when writing fails; the shell goes on without it. */
    private readonly what: string,
  ) {}

  /** The text kept, or null. */
  read(): string | null {
    try {
      this.last = readFileSync(this.path, "utf8");
      return this.last;
    } catch {
      return null;
    }
  }

  /** Keep this text, or nothing (null). The same text isn't written twice. */
  write(text: string | null): void {
    if (text === this.last) return;
    this.last = text;
    try {
      if (text === null) unlinkSync(this.path);
      else writeTextAtomic(this.path, text);
    } catch (error) {
      if (text === null && codeOf(error) === "ENOENT") return;
      if (this.complained) return;
      this.complained = true;
      console.error(`dashi-shell: could not keep ${this.what} for a restart:`, error instanceof Error ? error.message : error);
    }
  }
}
