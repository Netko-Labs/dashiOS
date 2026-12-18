/**
 * A private dbus-daemon for tests: its own config in a temporary directory,
 * no service activation, nothing of the host's session. `start()` resolves
 * with its address, or null when this machine has no dbus-daemon (the test
 * then skips itself).
 */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export interface PrivateBus {
  address: string;
  stop(): void;
}

export async function startPrivateBus(prefix: string): Promise<PrivateBus | null> {
  const daemon = Bun.which("dbus-daemon");
  if (!daemon) return null;
  const dir = mkdtempSync(join(tmpdir(), `${prefix}-`));
  const socket = join(dir, "bus");
  const address = `unix:path=${socket}`;
  const config = join(dir, "bus.conf");
  writeFileSync(
    config,
    `<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig>
  <type>session</type>
  <listen>${address}</listen>
  <auth>EXTERNAL</auth>
  <policy context="default">
    <allow send_destination="*" eavesdrop="true"/>
    <allow eavesdrop="true"/>
    <allow own="*"/>
  </policy>
</busconfig>
`,
  );
  const bus = Bun.spawn([daemon, "--config-file", config, "--nofork", "--print-address"], { stdout: "pipe", stderr: "inherit" });
  function stop() {
    bus.kill();
    rmSync(dir, { recursive: true, force: true });
  }
  // bind() creates the socket before listen() can accept clients. Wait for
  // the daemon to announce its address so the first connection is safe.
  const ready = bus.stdout.getReader();
  try {
    if ((await ready.read()).done) throw new Error("dbus-daemon exited before announcing its address");
    return { address, stop };
  } catch (error) {
    stop();
    throw error;
  } finally {
    ready.releaseLock();
  }
}
