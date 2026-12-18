/**
 * Where a session's supervisor says its pid: `$XDG_RUNTIME_DIR/dashi-session.pid`,
 * so `dashi-session reload-shell` (reload.ts) can find it from any terminal,
 * an ssh login included. Only the session that owns the display writes it; a
 * nested one never takes the real one's place.
 */

import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const PID_FILE = "dashi-session.pid";

/** The pid file's path, or null without a runtime directory. */
export function pidFilePath(env: Readonly<Record<string, string | undefined>>): string | null {
  const dir = env.XDG_RUNTIME_DIR;
  return dir ? join(dir, PID_FILE) : null;
}

/** The pid a pid file holds, or null when there is none or it is not a pid. */
export function readPidFile(path: string, read: (path: string) => string | null): number | null {
  const text = read(path)?.trim() ?? "";
  if (!/^[1-9]\d*$/.test(text)) return null;
  return Number(text);
}

/** Write this session's pid; a failure is logged, and the session goes on without it. */
export function writePidFile(path: string, pid: number, log: (message: string) => void): void {
  try {
    writeFileSync(path, `${pid}\n`);
  } catch (error) {
    log(`could not write ${path}: ${String(error)}`);
  }
}

/** Remove the pid file, if it still holds this session's pid (a newer session's stays). */
export function clearPidFile(path: string, pid: number): void {
  const read = (file: string) => {
    try {
      return readFileSync(file, "utf8");
    } catch {
      return null;
    }
  };
  if (readPidFile(path, read) === pid) rmSync(path, { force: true });
}
