/**
 * "Using the graphics card": the processes holding the card's device nodes
 * open (its /dev/dri card and render nodes, /dev/nvidiaN), which keep it
 * awake. Found the way cardwire's --lsof does, from /proc/<pid>/fd; the
 * shell sees the person's own processes, the ones it can quit. Names the
 * shell can't see (another user's, a system service's) come from cardwire's
 * `Lsof()` when it runs, listed without Quit.
 *
 * Each holder's draw is an estimate: the card's own draw when the kernel
 * reports it (hwmon on the card), shared among the holders, else the
 * typical cost of keeping a laptop graphics card awake.
 */

import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ProcessFds } from "../shared/processes/index.ts";

/** What an awake, lightly used laptop graphics card draws, when nothing better is known. */
export const AWAKE_WATTS = 8;

export interface Holder {
  /** Empty when only cardwire named it: the shell can't see it, so it isn't ours to quit. */
  pids: number[];
  name: string;
  /** Watts, estimated. */
  watts: number | null;
}

/**
 * The compositor is never a holder: it opens the card only while a screen is
 * connected to it, a client's buffer only the card reads is on screen, or the
 * shell keeps it (IPC `gpus`), each the reason in its own right; and quitting
 * it would end the session.
 */
const COMPOSITOR = "dashi-comp";

/** The processes among `processes` holding any of `nodes`, never the shell itself or the compositor. */
export function holdingProcesses(processes: readonly ProcessFds[], nodes: readonly string[], self: number = process.pid): ProcessFds[] {
  const wanted = new Set(nodes);
  return processes.filter((proc) => proc.pid !== self && proc.comm !== COMPOSITOR && proc.links.some((link) => wanted.has(link)));
}

/**
 * Holders by app: the processes grouped under the name `nameOf` gives each
 * pid (the app's, from its windows; else the process name), then the names
 * only cardwire saw. The draw is shared out evenly.
 */
export function groupHolders(
  processes: readonly ProcessFds[],
  nameOf: (holder: ProcessFds) => string,
  unseen: readonly string[],
  cardWatts: number | null,
): Holder[] {
  const groups = new Map<string, number[]>();
  const comms = new Set<string>();
  for (const proc of processes) {
    const name = nameOf(proc);
    comms.add(proc.comm);
    groups.set(name, [...(groups.get(name) ?? []), proc.pid]);
  }
  const holders: Holder[] = [...groups].map(([name, pids]) => ({ name, pids, watts: null }));
  for (const name of unseen) if (name !== COMPOSITOR && !comms.has(name) && !groups.has(name)) holders.push({ name, pids: [], watts: null });
  const total = cardWatts ?? (holders.length > 0 ? AWAKE_WATTS : null);
  return holders.map((holder) => ({ ...holder, watts: total === null ? null : Math.round((total / holders.length) * 10) / 10 }));
}

/** The card's own draw in watts, when its driver reports it in hwmon (amdgpu does; NVIDIA's doesn't, and asking nvidia-smi would wake it). */
export async function readCardWatts(pci: string, root = "/sys/bus/pci/devices"): Promise<number | null> {
  const hwmon = join(root, pci, "hwmon");
  let entries: string[];
  try {
    entries = await readdir(hwmon);
  } catch {
    return null;
  }
  for (const entry of entries) {
    for (const file of ["power1_average", "power1_input"]) {
      try {
        const microwatts = Number((await readFile(join(hwmon, entry, file), "utf8")).trim());
        if (Number.isFinite(microwatts) && microwatts >= 0) return Math.round(microwatts / 100_000) / 10;
      } catch {
        // Not this file.
      }
    }
  }
  return null;
}
