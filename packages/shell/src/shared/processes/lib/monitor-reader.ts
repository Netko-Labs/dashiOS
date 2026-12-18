/**
 * One thread for the shell's battery and graphics monitors. Keep command
 * lines and the identity cache here. Only CPU accounting fields or the
 * processes with a matching device go back to the UI.
 */

import { deviceUsers, type ProcessFds } from "../devices.ts";
import type { AppCatalog } from "../identity.ts";
import { type CpuLook, type CpuSample, readerMemory, readProcesses, sysconf } from "../read.ts";

export type Scan = { kind: "devices"; nodes: readonly string[] } | { kind: "cpu"; apps?: AppCatalog };
export type Result = { kind: "devices"; holders: ProcessFds[] } | { kind: "cpu"; look: CpuLook } | { kind: "error"; message: string };
export type Request = { id: number; scan: Scan };
export type Reply = { id: number; result: Result };

const memory = readerMemory();
const ownUid = process.getuid?.() ?? -1;
let apps: AppCatalog | undefined;
let hz: number | undefined;
let pageSize: number | undefined;

function cpu(catalog?: AppCatalog): CpuLook {
  if (catalog) {
    apps = catalog;
    memory.known.clear();
  }
  hz ??= sysconf("CLK_TCK", 100);
  pageSize ??= sysconf("PAGESIZE", 4096);
  const samples = readProcesses({ io: false, sockets: false, kernel: false, pageSize, memory, ownUid, apps });
  const processes = new Map<number, CpuSample>();
  for (const { pid, ppid, uid, name, cpuTicks, starttime, app, kernel } of samples.values()) {
    processes.set(pid, { pid, ppid, uid, name, cpuTicks, starttime, app, kernel });
  }
  return { processes, hz };
}

declare const self: Worker;

self.onmessage = (event: MessageEvent<Request>) => {
  const { id, scan } = event.data;
  try {
    const result: Result = scan.kind === "devices" ? { kind: "devices", holders: deviceUsers(scan.nodes) } : { kind: "cpu", look: cpu(scan.apps) };
    self.postMessage({ id, result } satisfies Reply);
  } catch (error) {
    self.postMessage({ id, result: { kind: "error", message: String(error) } } satisfies Reply);
  }
};
