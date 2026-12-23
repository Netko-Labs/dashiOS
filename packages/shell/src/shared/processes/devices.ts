/** Which processes hold device nodes open. The expensive walk runs in the shell's process reader. */

import { readdirSync, readFileSync, readlinkSync } from "node:fs";
import { parseStat } from "./proc.ts";

export interface ProcessFds {
  pid: number;
  comm: string;
  /** Nearest first, so a helper can be named by a parent with a window. */
  parents?: readonly number[];
  /** Matching device nodes. One is enough to identify a holder. */
  links: readonly string[];
  /** A live scan keeps the descriptor and process identity for a final check before signalling. */
  match?: { fd: string; node: string; starttime: number };
}

/** A descriptor can close at any point and another user's files may be inaccessible. */
function matchingFd(base: string, nodes: ReadonlySet<string>): { fd: string; node: string } | null {
  let fds: string[];
  try {
    fds = readdirSync(base);
  } catch {
    return null;
  }
  for (const fd of fds) {
    try {
      const node = readlinkSync(`${base}/${fd}`);
      if (nodes.has(node)) return { fd, node };
    } catch {
      // Closed while reading.
    }
  }
  return null;
}

/** As before, look at most eight processes up the tree, including the holder itself. */
function parentsOf(root: string, parent: number): number[] {
  const parents: number[] = [];
  let pid = parent;
  while (pid > 1 && parents.length < 7) {
    parents.push(pid);
    try {
      const stat = parseStat(readFileSync(`${root}/${pid}/stat`, "utf8"));
      if (!stat) break;
      pid = stat.ppid;
    } catch {
      break;
    }
  }
  return parents;
}

/** A failed listing of /proc itself must never count as "nobody is using the device". */
export function deviceUsers(nodes: readonly string[], root = "/proc", self = process.pid): ProcessFds[] {
  if (nodes.length === 0) return [];
  const wanted = new Set(nodes);
  const found: ProcessFds[] = [];
  for (const entry of readdirSync(root)) {
    if (!/^\d+$/.test(entry) || Number(entry) === self) continue;
    const base = `${root}/${entry}`;
    const match = matchingFd(`${base}/fd`, wanted);
    if (!match) continue;
    try {
      const stat = parseStat(readFileSync(`${base}/stat`, "utf8"));
      if (stat?.pid !== Number(entry)) continue;
      found.push({ pid: stat.pid, comm: stat.comm, parents: parentsOf(root, stat.ppid), links: [match.node], match: { ...match, starttime: stat.starttime } });
    } catch {
      // The process exited while looking.
    }
  }
  return found;
}

/** A worker reply may have spent time in the queue. Check just its matching descriptor and pid identity again. */
export function stillHolding({ pid, comm, match }: ProcessFds, root = "/proc"): boolean {
  if (!match) return false;
  try {
    const stat = parseStat(readFileSync(`${root}/${pid}/stat`, "utf8"));
    return stat?.pid === pid && stat.starttime === match.starttime && stat.comm === comm && readlinkSync(`${root}/${pid}/fd/${match.fd}`) === match.node;
  } catch {
    return false;
  }
}
