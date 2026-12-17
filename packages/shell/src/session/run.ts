/**
 * The Dashi session: what dashi-comp runs as its `-c` command (the compositor
 * grants screen capture to that process and its descendants, so every session
 * service starts here). It tells systemd and D-Bus where the display is (when
 * dashi-session says this session owns it), starts the shell, restarts it when
 * it crashes, and ends when it is told to (SIGTERM, SIGINT) or when the
 * compositor goes away.
 */

import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { captureWithTimeout, importSessionEnvironment, runWithTimeout } from "./lib/environment.ts";
import { startKeyring } from "./lib/keyring.ts";
import { watchCompositor } from "./lib/parent.ts";
import { clearPidFile, pidFilePath, writePidFile } from "./lib/pid-file.ts";
import { Service, type ServiceDeps, type ServiceSpec } from "./lib/service.ts";
import { shellEntry } from "./lib/shell-entry.ts";
import { log, systemDeps } from "./lib/system.ts";
import { startSessionTarget, stopSessionTarget, stopSessionTargetNow } from "./lib/target.ts";

const shellDir = fileURLToPath(new URL("../../", import.meta.url));

/** The services of a session; add the ones that should outlive the shell here. */
export function sessionServices(): ServiceSpec[] {
  return [
    {
      name: "shell",
      cmd: [process.execPath, `${shellDir}${shellEntry()}`],
      cwd: shellDir,
      essential: true,
    },
  ];
}

/** Start a command and let it run: nothing here waits for it. */
function spawnAndForget(command: readonly string[]): void {
  try {
    Bun.spawn([...command], { stdin: "ignore", stdout: "ignore", stderr: "ignore" }).unref();
  } catch (error) {
    log(`could not run ${command[0]}: ${String(error)}`);
  }
}

/** Run the session to its end; resolves with the exit code. */
export async function runSession(specs: readonly ServiceSpec[] = sessionServices(), deps: ServiceDeps = systemDeps): Promise<number> {
  log(`session starting (pid ${process.pid}, WAYLAND_DISPLAY=${process.env.WAYLAND_DISPLAY ?? "unset"})`);
  const ownsDisplay = process.env.DASHI_IMPORT_ENVIRONMENT === "1";
  // Only a session that owns the display may publish it or start its keyring:
  // a nested one would point the host desktop's portals and D-Bus-activated
  // apps at itself.
  if (ownsDisplay) {
    // First, so its socket is part of what gets published.
    Object.assign(process.env, await startKeyring({ which: Bun.which, run: captureWithTimeout, log, exists: existsSync }));
    await importSessionEnvironment({ env: process.env, which: Bun.which, run: runWithTimeout, log });
    // Then the session target, which the portal and other session services need.
    await startSessionTarget({ env: process.env, which: Bun.which, run: runWithTimeout, log });
  } else {
    log("not telling systemd/D-Bus about this display (nested, or not started by dashi-session)");
  }

  const services = specs.map((spec) => new Service(spec, deps));
  let ending = false;
  const end = (reason: string) => {
    if (ending) return;
    ending = true;
    log(`session ending: ${reason}`);
    // First, and without waiting: a logout kills what is left of the session before the shell has stopped.
    if (ownsDisplay) stopSessionTargetNow({ which: Bun.which, spawn: spawnAndForget });
    void Promise.all(services.map((service) => service.stop()));
  };

  process.on("SIGTERM", () => end("SIGTERM"));
  process.on("SIGINT", () => end("SIGINT"));
  // `dashi-session reload-shell`: the shell starts again from its installed files; not a crash.
  process.on("SIGUSR1", () => {
    log("reload asked (SIGUSR1)");
    for (const service of services) service.reload();
  });
  const pidFile = ownsDisplay ? pidFilePath(process.env) : null;
  if (pidFile) writePidFile(pidFile, process.pid, log);
  const stopWatching = watchCompositor(() => end("dashi-comp exited"));

  let code = 0;
  await Promise.all(
    services.map(async (service) => {
      if ((await service.start()) === "gave-up" && service.spec.essential) {
        code = 1;
        log(`the ${service.spec.name} cannot be kept running, so the session is over: press Ctrl+Alt+Backspace to leave it, or Ctrl+Alt+F3 for a console`);
        end(`${service.spec.name} gave up`);
      }
    }),
  );
  stopWatching();
  if (pidFile) clearPidFile(pidFile, process.pid);
  if (ownsDisplay) await stopSessionTarget({ which: Bun.which, run: runWithTimeout });
  log(`session over (exit ${code})`);
  return code;
}
