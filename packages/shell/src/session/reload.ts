/**
 * `dashi-session reload-shell`: load a newly installed shell without logging
 * out. The supervisor (run.ts) is told with SIGUSR1; it stops the shell and
 * starts the installed one at once, which is not a crash (lib/service.ts).
 * Apps and their windows stay, and so does the compositor; this says when
 * the compositor, or the Metal host of open apps, is older than what is
 * installed, since only a new login (or reopening the app) loads those.
 */

import { readdirSync, readFileSync, readlinkSync } from "node:fs";
import { basename } from "node:path";
import { pidFilePath, readPidFile } from "./lib/pid-file.ts";
import { allPids, childrenOf, commandOf, environOf, exeOf, groupOf, type ProcReader, parentOf } from "./lib/proc.ts";
import { SHELL_ENTRIES } from "./lib/shell-entry.ts";

export interface ReloadDeps {
  env: Readonly<Record<string, string | undefined>>;
  proc: ProcReader;
  signal(pid: number, signal: "SIGUSR1"): boolean;
  sleep(ms: number): Promise<void>;
  print(line: string): void;
}

/** How long the new shell gets to start before this stops waiting. */
export const RELOAD_WAIT_MS = 10_000;
const POLL_MS = 100;

export const STALE_COMPOSITOR = "The new compositor loads at the next login.";
export const STALE_APP_HOSTS = "Open apps keep the old Metal host until they are reopened.";

/** The session's supervisor, or null when none runs here. */
function findSupervisor(deps: ReloadDeps): number | null {
  const path = pidFilePath(deps.env);
  const pid = path ? readPidFile(path, deps.proc.read) : null;
  if (pid === null) return null;
  // A stale file's pid may be anyone's now: it must be the supervisor.
  return commandOf(deps.proc, pid).some((arg) => arg.endsWith("/src/session.ts")) ? pid : null;
}

/** The shell's pid: the supervisor's child that runs one of the shells. */
export function shellOf(proc: ProcReader, supervisor: number): number | null {
  return childrenOf(proc, supervisor).find((pid) => commandOf(proc, pid).some((arg) => SHELL_ENTRIES.some((entry) => arg.endsWith(`/${entry}`)))) ?? null;
}

/** What is older than what is installed and stays so after the reload: one line each. */
export function staleLines(proc: ProcReader, supervisor: number, shell: number | null): string[] {
  const lines: string[] = [];
  const comp = Number(environOf(proc, supervisor, "DASHI_COMP_PID")) || parentOf(proc, supervisor);
  if (comp !== null && exeOf(proc, comp)?.replaced) lines.push(STALE_COMPOSITOR);
  // The shell's own hosts are in its group and go with it; any other old host is an app's.
  const appHost = allPids(proc).some((pid) => {
    const exe = exeOf(proc, pid);
    return exe?.replaced === true && basename(exe.path).startsWith("mirin-metal-host") && groupOf(proc, pid) !== shell;
  });
  if (appHost) lines.push(STALE_APP_HOSTS);
  return lines;
}

/** Reload the shell; resolves with the exit code. */
export async function reloadShell(deps: ReloadDeps): Promise<number> {
  const supervisor = findSupervisor(deps);
  if (supervisor === null) {
    deps.print("No Dashi session is running here.");
    return 1;
  }
  const old = shellOf(deps.proc, supervisor);
  for (const line of staleLines(deps.proc, supervisor, old)) deps.print(line);
  if (!deps.signal(supervisor, "SIGUSR1")) {
    deps.print("The session could not be asked to reload the shell.");
    return 1;
  }
  for (let waited = 0; waited < RELOAD_WAIT_MS; waited += POLL_MS) {
    await deps.sleep(POLL_MS);
    const shell = shellOf(deps.proc, supervisor);
    if (shell !== null && shell !== old) {
      deps.print(`Reloaded the shell (pid ${old ?? "none"} → ${shell}).`);
      return 0;
    }
  }
  deps.print("The shell has not started again yet; see ~/.local/state/dashi/dashi.log.");
  return 1;
}

/** Never throws: what can't be read is null (another user's process, one that just ended). */
function quietly<T>(read: () => T): T | null {
  try {
    return read();
  } catch {
    return null;
  }
}

/** The real /proc, signals, clock and terminal. */
export function systemReloadDeps(): ReloadDeps {
  return {
    env: { XDG_RUNTIME_DIR: `/run/user/${process.getuid?.() ?? 0}`, ...process.env },
    proc: {
      read: (path) => quietly(() => readFileSync(path, "utf8")),
      link: (path) => quietly(() => readlinkSync(path)),
      list: (path) => quietly(() => readdirSync(path)) ?? [],
    },
    signal: (pid, signal) => quietly(() => process.kill(pid, signal)) ?? false,
    sleep: (ms) => Bun.sleep(ms),
    print: (line) => console.log(line),
  };
}
