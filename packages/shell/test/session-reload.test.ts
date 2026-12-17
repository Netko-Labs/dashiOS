import { describe, expect, test } from "bun:test";
import { readPidFile } from "../src/session/lib/pid-file.ts";
import type { ProcReader } from "../src/session/lib/proc.ts";
import { type ExitInfo, type RunningChild, Service, type ServiceDeps } from "../src/session/lib/service.ts";
import { type ReloadDeps, reloadShell, STALE_APP_HOSTS, STALE_COMPOSITOR, shellOf, staleLines } from "../src/session/reload.ts";
import { until } from "./support/time.ts";

/** A supervisor's world where SIGTERM ends a child at once and sleeps never pass on their own. */
function fakeService() {
  const lines: string[] = [];
  const children: { pid: number; end: (exit: ExitInfo) => void }[] = [];
  const sleeps: number[] = [];
  let next = 100;
  const deps: ServiceDeps = {
    spawn(): RunningChild {
      const pid = next++;
      let end: (exit: ExitInfo) => void = () => {};
      const exited = new Promise<ExitInfo>((resolve) => (end = resolve));
      children.push({ pid, end });
      return { pid, exited };
    },
    signal(pid, signal) {
      const child = children.find((entry) => entry.pid === pid);
      if (child && signal === "SIGTERM") child.end({ code: 0, signal: null });
      return false; // the group is empty: nothing to reap
    },
    sleep: (ms) => {
      sleeps.push(ms);
      return new Promise(() => {});
    },
    now: () => 0,
    log: (line) => lines.push(line),
  };
  return { deps, lines, children, sleeps };
}

describe("Service.reload", () => {
  test("starts the service again at once, without counting a crash, as often as asked", async () => {
    const world = fakeService();
    const service = new Service({ name: "shell", cmd: ["shell"] }, world.deps, { giveUpAfter: 2 });
    void service.start();
    await until(() => world.children.length === 1);
    for (let round = 2; round <= 6; round++) {
      service.reload();
      await until(() => world.children.length === round, `start ${round}`);
    }
    expect(world.lines.join("\n")).not.toMatch(/crash|GIVING UP/);
    expect(world.lines.filter((line) => line.includes("starting the installed one"))).toHaveLength(5);
    // Only the stop grace's timers: no backoff pause.
    expect(world.sleeps.every((ms) => ms === 3_000)).toBe(true);
  });

  test("a crash still counts, and a reload during its pause restarts at once", async () => {
    const world = fakeService();
    const service = new Service({ name: "shell", cmd: ["shell"] }, world.deps);
    void service.start();
    await until(() => world.children.length === 1);
    world.children[0]?.end({ code: 1, signal: null });
    await until(() => world.lines.some((line) => line.includes("crash 1")));
    service.reload();
    await until(() => world.children.length === 2);
  });
});

/** /proc with a supervisor (10), its compositor (5), its shell (20) and the given extra processes. */
function fakeProc(extra: Record<number, { exe: string; group: number }>, options: { compReplaced?: boolean } = {}): ProcReader {
  const files: Record<string, string> = {
    "/run/user/1000/dashi-session.pid": "10\n",
    "/proc/10/cmdline": "/usr/libexec/dashi/bin/bun\0/usr/share/dashi/shell/src/session.ts\0",
    "/proc/10/environ": "HOME=/home/alexk\0DASHI_COMP_PID=5\0",
    "/proc/10/stat": "10 (bun) S 5 10 10",
    "/proc/10/task/10/children": "20 ",
    "/proc/20/cmdline": "/usr/libexec/dashi/bin/bun\0/usr/share/dashi/shell/src/main.tsx\0",
  };
  const links: Record<string, string> = { "/proc/5/exe": `/usr/bin/dashi-comp${options.compReplaced ? " (deleted)" : ""}` };
  for (const [pid, entry] of Object.entries(extra)) {
    links[`/proc/${pid}/exe`] = entry.exe;
    files[`/proc/${pid}/stat`] = `${pid} (mirin-metal-hos) S 1 ${entry.group} ${entry.group}`;
  }
  return {
    read: (path) => files[path] ?? null,
    link: (path) => links[path] ?? null,
    list: () => ["5", "10", "20", "self", ...Object.keys(extra)],
  };
}

describe("dashi-session reload-shell", () => {
  test("says when the compositor and apps' Metal hosts are older than what is installed", () => {
    const old = "/usr/libexec/dashi/mirin-metal-host (deleted)";
    expect(staleLines(fakeProc({}), 10, 20)).toEqual([]);
    expect(staleLines(fakeProc({}, { compReplaced: true }), 10, 20)).toEqual([STALE_COMPOSITOR]);
    // The shell's own old hosts go with it: nothing to say.
    expect(staleLines(fakeProc({ 31: { exe: old, group: 20 } }), 10, 20)).toEqual([]);
    expect(staleLines(fakeProc({ 41: { exe: old, group: 41 } }), 10, 20)).toEqual([STALE_APP_HOSTS]);
  });

  test("finds the TV's shell as it does the desktop's", () => {
    const proc = fakeProc({});
    const television = { ...proc, read: (path: string) => (path === "/proc/20/cmdline" ? "bun\0/x/src/television/main.tsx\0" : proc.read(path)) };
    expect([shellOf(proc, 10), shellOf(television, 10)]).toEqual([20, 20]);
  });

  test("signals the supervisor and waits for the new shell", async () => {
    const proc = fakeProc({}, { compReplaced: true });
    const printed: string[] = [];
    const signals: number[] = [];
    let polls = 0;
    const deps: ReloadDeps = {
      env: { XDG_RUNTIME_DIR: "/run/user/1000" },
      proc: {
        ...proc,
        // The new shell (21) shows on the third look.
        read: (path) => (path === "/proc/10/task/10/children" && polls >= 3 ? "21 " : path === "/proc/21/cmdline" ? "bun\0/x/src/main.tsx\0" : proc.read(path)),
      },
      signal: (pid) => {
        signals.push(pid);
        return true;
      },
      sleep: async () => void polls++,
      print: (line) => printed.push(line),
    };
    expect(await reloadShell(deps)).toBe(0);
    expect(signals).toEqual([10]);
    expect(printed).toEqual([STALE_COMPOSITOR, "Reloaded the shell (pid 20 → 21)."]);
  });

  test("without a session, or with a stale pid file, says so", async () => {
    const printed: string[] = [];
    const deps: ReloadDeps = {
      env: { XDG_RUNTIME_DIR: "/run/user/1000" },
      proc: { read: (path) => (path.endsWith(".pid") ? "77\n" : null), link: () => null, list: () => [] },
      signal: () => true,
      sleep: async () => {},
      print: (line) => printed.push(line),
    };
    expect(await reloadShell(deps)).toBe(1);
    expect(printed).toEqual(["No Dashi session is running here."]);
    expect(readPidFile("x", () => "not a pid")).toBeNull();
  });
});
