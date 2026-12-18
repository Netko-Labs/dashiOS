/**
 * Whether OpenLogi's agent runs in this session (D1676): then it drives the
 * mice, and Dashi lets go of them. The shell looks, since the hardware
 * service can't see the session's processes. Dashi never stops, disables or
 * removes OpenLogi: the person switches (docs/hardware.md, "Mice").
 */

import { readdir, readFile, stat } from "node:fs/promises";

/** The agent's process name (`/usr/bin/openlogi-agent`, its user unit `openlogi-agent.service`). */
export const OPENLOGI_AGENT = "openlogi-agent";

/** True when a process of this user named `openlogi-agent` runs. */
export async function openLogiRuns(proc = "/proc", uid: number = process.getuid?.() ?? -1): Promise<boolean> {
  let entries: string[];
  try {
    entries = await readdir(proc);
  } catch {
    return false;
  }
  for (const pid of entries) {
    if (!/^\d+$/.test(pid)) continue;
    try {
      const comm = (await readFile(`${proc}/${pid}/comm`, "utf8")).trim();
      if (comm !== OPENLOGI_AGENT) continue;
      if ((await stat(`${proc}/${pid}`)).uid === uid) return true;
    } catch {
      // Gone meanwhile.
    }
  }
  return false;
}
