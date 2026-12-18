/**
 * Give the threads handling input and drawing the desktop a better turn on a
 * busy CPU. RealtimeKit (Fedora rtkit, GPL-3.0-or-later AND MIT) runs separately.
 * Its high-priority call changes nice on one thread, with
 * reset-on-fork. Scheduling stays time-shared. An app the shell starts, the
 * build it runs and the shell's own workers keep ordinary priority.
 */

import { readFile, readlink, realpath } from "node:fs/promises";
import { getPriority } from "node:os";
import type { DBusConnection } from "../../shared/dbus/index.ts";
import type { HostRegistry } from "../../shared/metal/index.ts";
import { type Above, isRealSession } from "../../shared/session-power/index.ts";

const RTKIT = "org.freedesktop.RealtimeKit1";
const UI_NICE = -8;
/** Let hosts starting together settle and menus that close right away go. No polling. */
const SETTLE_MS = 1000;
const REQUEST_MS = 1000;
// Fedora's rtkit shares 15 processes and 25 requests per 20 s among a user's
// clients. Leave room for audio even if a series of popovers keeps opening.
// Seven covers a single bar, the Dock and the resident and standby hosts.
const MAX_HOSTS = 7;
const HOST_BURST = 8;
const BURST_MS = 20_000;

type Bus = Pick<DBusConnection, "call">;
interface PriorityDeps {
  link: { bus(): Promise<Bus> };
  hosts: Pick<HostRegistry, "onStart">;
  children(): Promise<number[]>;
  nice?(pid: number): number;
}

/** A shell child in its process group running the actual host binary. Apps start detached. */
export function isShellHost(shell: number, binary: string, exe: string, stat: string): boolean {
  const end = stat.lastIndexOf(")");
  if (end < 0 || exe !== binary) return false;
  // Fields 4 and 5 after "pid (comm) state". A comm can have spaces and parentheses.
  const [, parent, group] = stat.slice(end + 2).split(" ");
  return Number(parent) === shell && Number(group) === shell;
}

/**
 * mirin's transport doesn't expose a pid. Only look at the main thread's
 * direct children, asynchronously, after a host starts. A child that left
 * meanwhile (or an unreadable /proc) simply gets no request.
 */
export async function shellHosts(binary: string): Promise<number[]> {
  const shell = process.pid;
  const [exe, children] = await Promise.all([realpath(binary), readFile(`/proc/self/task/${shell}/children`, "utf8")]);
  const pids = children
    .trim()
    .split(/\s+/)
    .map(Number)
    .filter((pid) => pid > 1);
  const hosts = await Promise.all(
    pids.map(async (pid) => {
      try {
        const path = `/proc/${pid}`;
        const [child, stat] = await Promise.all([readlink(`${path}/exe`), readFile(`${path}/stat`, "utf8")]);
        return isShellHost(shell, exe, child, stat) ? pid : null;
      } catch {
        return null;
      }
    }),
  );
  return hosts.filter((pid) => pid !== null);
}

async function request(bus: Bus, pid: number, nice: (pid: number) => number): Promise<boolean> {
  try {
    // Preserve an explicit nice value. The compositor also survives a shell reload.
    if (nice(pid) !== 0) return false;
    await bus.call(
      {
        destination: RTKIT,
        path: "/org/freedesktop/RealtimeKit1",
        interface: RTKIT,
        member: "MakeThreadHighPriorityWithPID",
        signature: "tti",
        body: [pid, pid, UI_NICE],
      },
      REQUEST_MS,
    );
    return true;
  } catch {
    // Optional. No interactive authentication, retry loop or fallback to real-time scheduling.
    return false;
  }
}

/** Asynchronous from the first request. The desktop must start even without the system bus. */
export function prioritizeUi(above: Above, { link, hosts, children, nice = getPriority }: PriorityDeps): () => void {
  const compositor = above.compositor;
  if (!isRealSession(above) || compositor === null) return () => {};
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let unsubscribe: (() => void) | undefined;
  const start = async () => {
    const bus = await link.bus();
    if (stopped) return;
    const granted = await Promise.all([request(bus, compositor, nice), request(bus, process.pid, nice)]);
    if (stopped || !granted.some(Boolean)) return;
    const asked = new Set<number>();
    let sent: number[] = [];
    const refresh = async () => {
      const pids = await children();
      if (stopped) return;
      const now = performance.now();
      sent = sent.filter((at) => now - at < BURST_MS);
      for (const pid of asked) if (!pids.includes(pid)) asked.delete(pid);
      for (const pid of pids) {
        if (asked.size >= MAX_HOSTS || sent.length >= HOST_BURST) break;
        if (asked.has(pid)) continue;
        asked.add(pid);
        sent.push(now);
        void request(bus, pid, nice);
      }
    };
    const schedule = () => {
      timer ??= setTimeout(() => {
        timer = undefined;
        void refresh().catch(() => {});
      }, SETTLE_MS);
    };
    unsubscribe = hosts.onStart(schedule);
    schedule();
  };
  void start().catch(() => {});
  return () => {
    stopped = true;
    clearTimeout(timer);
    unsubscribe?.();
  };
}
