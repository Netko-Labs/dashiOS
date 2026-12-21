/**
 * The sandbox an installed applet runs in: bubblewrap with only what its
 * manifest asks for (permissions.ts in @dashi/applet). Always: the system's
 * read-only /usr, the GPU for its Metal host, its own read-only folder at
 * /app, a private home (its data folder), the Wayland socket, and its own
 * applets socket. Nothing else unless asked:
 *
 *   network          the network namespace is shared (and /etc's resolver and certificates shown)
 *   network:HOST     no network: a socket to the proxy outside (net-proxy.ts) that lets through HTTPS to
 *                    those hosts only, a bridge inside on loopback (bin/dashi-net-bridge.ts) that Bun's
 *                    fetch finds through HTTPS_PROXY, and the certificates for TLS
 *   notifications    the session bus, through xdg-dbus-proxy, talking only to org.freedesktop.Notifications
 *   hardware.*       the system bus, through xdg-dbus-proxy, calling only dashi-hardware's methods for that
 *                    scope (docs/hardware.md); dashi-hardware's polkit actions still decide; never /sys writes;
 *                    hardware.displays reaches the monitors alone (Displays, SetDisplay, DisplaysChanged);
 *                    hardware.mice dashi-logitech alone (List, Set, SetButton, SwitchHost, Changed)
 *   dbus.BUS:NAME    that bus, through the proxy, talking only to NAME
 *   files.DIR[:read] that folder, read-write (or read-only)
 *
 * This module only plans: the argument lists are pure, and tested per
 * permission (test/applets-sandbox.test.ts). launcher.ts runs them.
 */

import { type Folder, type HardwareScope, type Manifest, type Permission, proxiedHosts } from "@dashi/applet";
import { MICE } from "@dashi/applet/mice";

/** dashi-hardware's name and object (docs/hardware.md). */
export const HARDWARE_BUS_NAME = "dev.dashi.Hardware1";
const HARDWARE = { destination: HARDWARE_BUS_NAME, path: "/dev/dashi/Hardware1" } as const;

/** The service a scope reaches, its interface named as its bus name: the mice have their own, dashi-logitech. */
const serviceOf = (scope: HardwareScope): { destination: string; path: string } => (scope === "mice" ? MICE : HARDWARE);

/** The methods each hardware scope may call; reading (sensors) comes with every scope but the monitors'. */
export const HARDWARE_METHODS: Readonly<Record<HardwareScope, readonly string[]>> = {
  sensors: ["Describe", "Get", "GetFanCurve", "CurveOptimizer", "BootGuard", "Slash"],
  power: ["Set", "SetMany"],
  lighting: ["Set", "SetSlash"],
  fans: ["GetFanCurve", "SetFanCurve", "ResetFanCurves"],
  tuning: ["Set", "SetMany", "SetCurveOptimizer", "ConfirmTuning", "ClearSavedTuning"],
  displays: ["Displays", "SetDisplay"],
  // Never Drive, which is the session's alone (who hears the buttons).
  mice: ["List", "Set", "SetButton", "SwitchHost"],
};

/** The signal each scope that reaches no machine hears; the machine's scopes hear `Changed`. */
const OWN_SIGNAL: Partial<Record<HardwareScope, string>> = { displays: "DisplaysChanged", mice: "Changed" };

/** Whether a scope reaches the machine (its sensors, its knobs, `Changed`); `displays` and `mice` reach only their own. */
const ofMachine = (scope: HardwareScope): boolean => OWN_SIGNAL[scope] === undefined;

/** Inside the sandbox. */
export const INSIDE = {
  app: "/app",
  bun: "/run/applet/bun",
  metalHost: "/run/applet/mirin-metal-host",
  /** The folder the shell's socket for this applet is in (a folder, so a restarted shell's new socket shows). */
  socketDir: "/run/applet/socket",
  systemBus: "/run/dbus/system_bus_socket",
  /** The proxied buses' folder (`busDirOf`): `system` and `session` in it. */
  busDir: "/run/applet/bus",
  /** The folder holding the network proxy's socket (net-proxy.ts), and the bridge that reaches it. */
  netDir: "/run/applet/net",
  netBridge: "/run/applet/net-bridge.ts",
} as const;

/** Where the bridge listens inside (bin/dashi-net-bridge.ts): the sandbox's own loopback. */
export const NET_BRIDGE_PROXY = "http://127.0.0.1:3128";

export interface SandboxPaths {
  /** ~/.local/share/dashi/applets/<id> */
  appletDir: string;
  /** ~/.local/share/dashi/applet-data/<id>: the applet's home inside. */
  dataDir: string;
  /** The person's home, the path HOME is inside too. */
  home: string;
  uid: number;
  /** $XDG_RUNTIME_DIR */
  runtimeDir: string;
  /** The folder holding this applet's own `applets.sock`. */
  socketDir: string;
  /** The Wayland socket's name in the runtime directory ("wayland-1"). */
  wayland: string;
  bun: string;
  metalHost: string;
  /** bin/dashi-net-bridge.ts, for an extension held to its hosts. */
  netBridge: string;
  /** The shell's Dark Mode switch (control-center.json), shown read-only. */
  appearance: string;
  /** The session bus's address, for the proxy. */
  sessionBus: string | null;
  systemBus: string;
  /** Where the proxy's sockets go (outside the sandbox). */
  proxyDir: string;
  /** The person's folders (XDG user dirs). */
  folders: Readonly<Record<Folder, string>>;
  lang?: string;
}

/** One xdg-dbus-proxy invocation: `xdg-dbus-proxy` + args. */
export interface ProxyPlan {
  args: string[];
  /** The sockets it makes, which must exist before bwrap starts. */
  sockets: string[];
}

export interface SandboxPlan {
  proxy: ProxyPlan | null;
  /** The network proxy the runner starts first (net-proxy.ts): its socket outside, and the hosts it lets through. */
  net: { socket: string; hosts: string[] } | null;
  bwrap: string[];
}

const FOLDER_DIRS: Readonly<Record<Folder, string>> = {
  downloads: "Downloads",
  documents: "Documents",
  pictures: "Pictures",
  music: "Music",
  videos: "Videos",
  desktop: "Desktop",
};

/**
 * The proxy's filter for each bus: `--talk=` names and `--call=` rules for what it has, from
 * `granted`. A name it asked for (`asked`) but had taken back stays visible (`--see=`), so a
 * call to it is refused as denied (org.freedesktop.DBus.Error.AccessDenied), not as missing.
 * The bus is proxied while it asked for it at all, so a proxy started again with less can
 * stand in for the one the sandbox began with (docs/applets.md, "Taking one back").
 */
export function busRules(granted: readonly Permission[], asked: readonly Permission[] = granted): { session: string[]; system: string[] } {
  const session = new Set<string>();
  const system = new Set<string>();
  const calls = new Set<string>();
  const signals = new Set<string>();
  for (const permission of granted) {
    if (permission.kind === "notifications") session.add("--talk=org.freedesktop.Notifications");
    if (permission.kind === "dbus") (permission.bus === "system" ? system : session).add(`--talk=${permission.name}`);
    if (permission.kind === "hardware") {
      // Only these calls, on the service's one object; its signal for the scope comes through.
      const { destination: name, path } = serviceOf(permission.scope);
      const machine = ofMachine(permission.scope);
      for (const method of [...(machine ? HARDWARE_METHODS.sensors : []), ...HARDWARE_METHODS[permission.scope]]) {
        calls.add(`--call=${name}=${name}.${method}@${path}`);
      }
      signals.add(`--broadcast=${name}=${name}.${OWN_SIGNAL[permission.scope] ?? "Changed"}@${path}`);
    }
  }
  for (const rule of [...[...calls].sort(), ...[...signals].sort()]) system.add(rule);
  const has = (rules: Set<string>, name: string): boolean => [...rules].some((rule) => rule.startsWith(`--talk=${name}`) || rule.startsWith(`--call=${name}=`));
  for (const permission of asked) {
    const seen = seenName(permission);
    if (!seen) continue;
    const rules = seen.bus === "system" ? system : session;
    if (!has(rules, seen.name)) rules.add(`--see=${seen.name}`);
  }
  return { session: [...session], system: [...system] };
}

/** The bus and name a permission reaches, for the proxy's `--see=` once it is taken back. */
function seenName(permission: Permission): { bus: "system" | "session"; name: string } | null {
  if (permission.kind === "notifications") return { bus: "session", name: "org.freedesktop.Notifications" };
  if (permission.kind === "dbus") return { bus: permission.bus, name: permission.name };
  if (permission.kind === "hardware") return { bus: "system", name: serviceOf(permission.scope).destination };
  return null;
}

/** The folder outside that holds an applet's proxied buses, bound whole at `INSIDE.busDir`, so a new proxy's socket shows inside. */
export const busDirOf = (id: string, paths: Pick<SandboxPaths, "proxyDir">): string => `${paths.proxyDir}/${id}.bus`;

export function proxyPlan(id: string, granted: readonly Permission[], paths: SandboxPaths, asked: readonly Permission[] = granted): ProxyPlan | null {
  const rules = busRules(granted, asked);
  const args: string[] = [];
  const sockets: string[] = [];
  const dir = busDirOf(id, paths);
  if (rules.session.length > 0 && paths.sessionBus) {
    const socket = `${dir}/session`;
    args.push(paths.sessionBus, socket, "--filter", ...rules.session);
    sockets.push(socket);
  }
  if (rules.system.length > 0) {
    const socket = `${dir}/system`;
    args.push(paths.systemBus, socket, "--filter", ...rules.system);
    sockets.push(socket);
  }
  return args.length > 0 ? { args, sockets } : null;
}

/**
 * bubblewrap's arguments for `manifest` (the command at the end), with only its `granted`
 * permissions (all of them unless some were taken back: installed.ts `grantedManifest`).
 */
export function sandboxPlan(manifest: Manifest, paths: SandboxPaths, granted: readonly Permission[] = manifest.permissions): SandboxPlan {
  const permissions = granted;
  const network = permissions.some((each) => each.kind === "network");
  const hosts = proxiedHosts(permissions);
  const netDir = hosts.length > 0 ? `${paths.proxyDir}/${manifest.id}.net` : null;
  const proxy = proxyPlan(manifest.id, permissions, paths, manifest.permissions);
  const sessionSocket = proxy?.sockets.some((socket) => socket.endsWith("/session"));
  const systemSocket = proxy?.sockets.some((socket) => socket.endsWith("/system"));
  const runtime = paths.runtimeDir;
  const args: string[] = ["--die-with-parent", "--new-session", "--unshare-all"];
  if (network) args.push("--share-net");
  args.push("--clearenv", "--ro-bind", "/usr", "/usr");
  for (const [link, target] of [
    ["/bin", "usr/bin"],
    ["/sbin", "usr/sbin"],
    ["/lib", "usr/lib"],
    ["/lib64", "usr/lib64"],
  ] as const)
    args.push("--symlink", target, link);
  // What libraries and fonts read from /etc; the GPU's driver lists.
  for (const path of ["/etc/ld.so.cache", "/etc/fonts", "/etc/alternatives", "/etc/vulkan", "/etc/glvnd", "/etc/egl", "/var/cache/fontconfig"])
    args.push("--ro-bind-try", path, path);
  if (network)
    for (const path of ["/etc/resolv.conf", "/etc/hosts", "/etc/nsswitch.conf", "/etc/pki", "/etc/ssl", "/etc/crypto-policies"])
      args.push("--ro-bind-try", path, path);
  // Held to its hosts: no resolver (the proxy resolves outside), only the certificates its TLS checks.
  else if (netDir) for (const path of ["/etc/pki", "/etc/ssl", "/etc/crypto-policies"]) args.push("--ro-bind-try", path, path);
  args.push("--proc", "/proc", "--dev", "/dev", "--dev-bind-try", "/dev/dri", "/dev/dri");
  // The GPU's driver finds its device here; read-only, and nothing is written through it.
  args.push("--ro-bind-try", "/sys/dev/char", "/sys/dev/char", "--ro-bind-try", "/sys/devices", "/sys/devices");
  // A scope of the machine reads the sensors (temperatures, fans, the battery's draw), read-only; changes go through dashi-hardware.
  if (permissions.some((each) => each.kind === "hardware" && ofMachine(each.scope)))
    for (const path of ["/sys/class/hwmon", "/sys/class/power_supply"]) args.push("--ro-bind-try", path, path);
  args.push("--tmpfs", "/tmp", "--perms", "0700", "--dir", runtime);
  args.push("--ro-bind", `${runtime}/${paths.wayland}`, `${runtime}/${paths.wayland}`);
  args.push("--ro-bind", paths.socketDir, INSIDE.socketDir);
  if (netDir) args.push("--ro-bind", netDir, INSIDE.netDir, "--ro-bind", paths.netBridge, INSIDE.netBridge);
  // The folder, not the sockets: a proxy started again with less (taking one back) shows inside at once.
  if (proxy) args.push("--ro-bind", busDirOf(manifest.id, paths), INSIDE.busDir);
  if (sessionSocket) args.push("--symlink", `${INSIDE.busDir}/session`, `${runtime}/bus`);
  if (systemSocket) args.push("--symlink", `${INSIDE.busDir}/system`, INSIDE.systemBus);
  args.push("--ro-bind", paths.appletDir, INSIDE.app);
  args.push("--ro-bind", paths.bun, INSIDE.bun, "--ro-bind", paths.metalHost, INSIDE.metalHost);
  args.push("--bind", paths.dataDir, paths.home);
  args.push("--ro-bind-try", paths.appearance, `${paths.home}/.local/state/dashi/control-center.json`);
  for (const permission of permissions) {
    if (permission.kind !== "files") continue;
    args.push(permission.write ? "--bind-try" : "--ro-bind-try", paths.folders[permission.folder], `${paths.home}/${FOLDER_DIRS[permission.folder]}`);
  }
  const env: Array<[string, string]> = [
    ["HOME", paths.home],
    ["PATH", "/usr/bin"],
    ["LANG", paths.lang ?? "C.UTF-8"],
    ["XDG_RUNTIME_DIR", runtime],
    ["XDG_SESSION_TYPE", "wayland"],
    ["WAYLAND_DISPLAY", paths.wayland],
    ["DASHI_APPLETS_SOCKET", `${INSIDE.socketDir}/applets.sock`],
    ["DASHI_METAL_HOST", INSIDE.metalHost],
    ["DASHI_APPLET_MANIFEST", `${INSIDE.app}/applet.json`],
    ["DASHI_APPLET_ID", manifest.id],
  ];
  if (sessionSocket) env.push(["DBUS_SESSION_BUS_ADDRESS", `unix:path=${INSIDE.busDir}/session`]);
  if (systemSocket) env.push(["DBUS_SYSTEM_BUS_ADDRESS", `unix:path=${INSIDE.busDir}/system`]);
  if (netDir) for (const key of ["HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy"]) env.push([key, NET_BRIDGE_PROXY]);
  for (const [key, value] of env) args.push("--setenv", key, value);
  args.push("--chdir", INSIDE.app, "--", INSIDE.bun, ...(netDir ? [INSIDE.netBridge] : []), `${INSIDE.app}/main.js`);
  return { proxy, net: netDir ? { socket: `${netDir}/proxy.sock`, hosts } : null, bwrap: args };
}

/** A systemd unit name for an applet: its id is already safe (reverse-DNS, lowercase). */
export const unitName = (id: string): string => `dashi-applet-${id}.service`;
