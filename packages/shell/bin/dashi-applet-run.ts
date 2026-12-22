/**
 * dashi-applet-run PLAN: one installed applet, in its sandbox. The shell's
 * launcher (src/applets/launcher.ts) starts this as a systemd user unit,
 * outside the shell's own processes (so the compositor never takes the
 * applet for the shell), with a plan it wrote: the xdg-dbus-proxy to start
 * first, if any, the network proxy for an extension held to its hosts
 * (src/applets/net-proxy.ts), and bubblewrap's arguments
 * (src/applets/lib/sandbox.ts). It waits for the proxies' sockets, runs
 * bubblewrap, and ends with it; the proxies go too.
 *
 * The shell writes the plan again when the person takes a permission back
 * (or gives one back) that only the proxies hold: a D-Bus scope or a host
 * (src/applets/launcher.ts `changeOf`). Then the proxies start again with
 * the new rules, on the same sockets, while the sandbox runs on: a call
 * through the bus from then on is refused as denied (docs/applets.md,
 * "Taking one back").
 */

import { existsSync, mkdirSync, readFileSync, rmSync, watch } from "node:fs";
import { basename, dirname } from "node:path";
import { list, maybe, nullable, obj, optional, str } from "@dashios/schema";
import { startNetProxy } from "../src/applets/net-proxy.ts";

interface Plan {
  proxy: { args: string[]; sockets: string[] } | null;
  net?: { socket: string; hosts: string[] } | null;
  bwrap: string[];
}

const PLAN = obj(
  {
    proxy: nullable(obj({ args: list(str()), sockets: list(str()) }, { strict: false })),
    net: optional(nullable(obj({ socket: str(), hosts: list(str()) }, { strict: false }))),
    bwrap: list(str()),
  },
  { strict: false },
);

function parsePlan(text: string): Plan | null {
  try {
    return maybe(PLAN, JSON.parse(text));
  } catch {
    return null;
  }
}

const path = Bun.argv[2];
const plan = path && existsSync(path) ? parsePlan(readFileSync(path, "utf8")) : null;
if (!plan) {
  console.error("dashi-applet-run: give the plan the shell wrote");
  process.exit(2);
}

const bwrap = Bun.which("bwrap");
if (!bwrap) {
  console.error("dashi-applet-run: bubblewrap (bwrap) is not installed");
  process.exit(1);
}

const dbusProxy = Bun.which("xdg-dbus-proxy");

/** Starts xdg-dbus-proxy with `wanted`'s rules and waits for its sockets; null when it didn't start. */
async function startProxy(wanted: NonNullable<Plan["proxy"]>): Promise<ReturnType<typeof Bun.spawn> | null> {
  if (!dbusProxy) return null;
  // A socket the proxy before left (a plan followed) goes first, so the wait below is for this one's.
  for (const socket of wanted.sockets) rmSync(socket, { force: true });
  const child = Bun.spawn([dbusProxy, ...wanted.args], { stdout: "inherit", stderr: "inherit" });
  const deadline = Date.now() + 5000;
  while (!wanted.sockets.every((socket) => existsSync(socket))) {
    if (Date.now() > deadline || child.exitCode !== null) {
      child.kill();
      return null;
    }
    await Bun.sleep(25);
  }
  return child;
}

let proxy: ReturnType<typeof Bun.spawn> | null = null;
if (plan.proxy) {
  if (!dbusProxy) {
    console.error("dashi-applet-run: xdg-dbus-proxy is not installed; the applet's bus permissions can't be given");
    process.exit(1);
  }
  proxy = await startProxy(plan.proxy);
  if (!proxy) {
    console.error("dashi-applet-run: the D-Bus proxy didn't start");
    process.exit(1);
  }
}

// Held to its hosts: the proxy listens before the sandbox binds its folder (this process is outside it, with the network).
if (plan.net) mkdirSync(dirname(plan.net.socket), { recursive: true, mode: 0o700 });
let net = plan.net ? startNetProxy({ socket: plan.net.socket, hosts: plan.net.hosts }) : null;

/** A new plan from the shell: the proxies follow it; the sandbox's arguments are the ones it started with. */
let current = plan;
let following: Promise<void> = Promise.resolve();
async function follow(): Promise<void> {
  const next = parsePlan(readFileSync(path as string, "utf8"));
  if (!next || JSON.stringify(next.bwrap) !== JSON.stringify(current.bwrap)) return;
  if (JSON.stringify(next.proxy) !== JSON.stringify(current.proxy)) {
    const old = proxy;
    old?.kill();
    await old?.exited;
    proxy = next.proxy ? await startProxy(next.proxy) : null;
    if (next.proxy && !proxy) console.error("dashi-applet-run: the D-Bus proxy didn't start again; the applet's bus is closed");
    else console.error("dashi-applet-run: the D-Bus proxy follows the applet's permissions now");
  }
  if (JSON.stringify(next.net ?? null) !== JSON.stringify(current.net ?? null)) {
    net?.stop();
    net = next.net ? startNetProxy({ socket: next.net.socket, hosts: next.net.hosts }) : null;
  }
  current = next;
}
const watcher = watch(dirname(path as string), (_event, name) => {
  if (name !== basename(path as string)) return;
  following = following.then(follow).catch((error) => console.error("dashi-applet-run: a new plan:", error));
});

const sandbox = Bun.spawn([bwrap, ...plan.bwrap], { stdout: "inherit", stderr: "inherit", stdin: "ignore" });
for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"] as const) process.on(signal, () => sandbox.kill(signal));
const code = await sandbox.exited;
watcher.close();
proxy?.kill();
net?.stop();
process.exit(code);
