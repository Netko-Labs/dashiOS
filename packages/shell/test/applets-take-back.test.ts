// Taking a permission back (Settings › Extensions; docs/applets.md, "Taking one back"): what leaves the
// proxies' rules, and whether the running applet keeps its sandbox (the proxies start again) or starts again.

import { expect, test } from "bun:test";
import { type Manifest, parseManifest } from "@dashi/applet";
import { changeOf } from "../src/applets/launcher.ts";
import { busRules, HARDWARE_BUS_NAME, type SandboxPaths, sandboxPlan } from "../src/applets/lib/sandbox.ts";
import { userFolders } from "../src/applets/lib/user-folders.ts";

const HOME = "/home/alex";

const PATHS: SandboxPaths = {
  appletDir: `${HOME}/.local/share/dashi/applets/dev.example.weather`,
  dataDir: `${HOME}/.local/share/dashi/applet-data/dev.example.weather`,
  home: HOME,
  uid: 1000,
  runtimeDir: "/run/user/1000",
  socketDir: "/run/user/1000/dashi-applets/dev.example.weather",
  wayland: "wayland-1",
  bun: "/usr/libexec/dashi/bin/bun",
  metalHost: "/usr/libexec/dashi/mirin-metal-host",
  netBridge: "/usr/share/dashi/shell/bin/dashi-net-bridge.ts",
  appearance: `${HOME}/.local/state/dashi/control-center.json`,
  sessionBus: "unix:path=/run/user/1000/bus",
  systemBus: "unix:path=/run/dbus/system_bus_socket",
  proxyDir: "/run/user/1000/dashi-applets/proxy",
  folders: userFolders(HOME, null),
};

function manifest(permissions: string[]): Manifest {
  const parsed = parseManifest({
    id: "dev.example.weather",
    name: "Weather",
    version: "0.1.0",
    dashi: ">=0.4",
    entry: "src/main.tsx",
    summary: "The weather where you are.",
    author: { name: "Alex Kim" },
    permissions,
  });
  if ("error" in parsed) throw new Error(parsed.error);
  return parsed;
}

test("a scope taken back: its calls leave the proxy, dashi-hardware stays seen, the sandbox is the same", () => {
  const call = (method: string): string => `--call=${HARDWARE_BUS_NAME}=${HARDWARE_BUS_NAME}.${method}@/dev/dashi/Hardware1`;
  const asked = manifest(["hardware.power", "hardware.fans"]);
  const kept = asked.permissions.filter((each) => !(each.kind === "hardware" && each.scope === "fans"));
  const rules = busRules(kept, asked.permissions).system;
  expect(rules).not.toContain(call("SetFanCurve"));
  expect(rules).not.toContain(call("ResetFanCurves"));
  expect(rules).toContain(call("SetMany"));
  // Every hardware scope taken back: the name is seen, so a call is refused as denied, not as missing.
  expect(busRules([], asked.permissions).system).toEqual([`--see=${HARDWARE_BUS_NAME}`]);
  expect(busRules([], manifest(["notifications"]).permissions).session).toEqual(["--see=org.freedesktop.Notifications"]);
  // The sandbox's arguments don't change: only the proxy does (launcher.ts changeOf).
  expect(sandboxPlan(asked, PATHS, kept).bwrap).toEqual(sandboxPlan(asked, PATHS).bwrap);
  expect(sandboxPlan(asked, PATHS, kept).proxy).not.toEqual(sandboxPlan(asked, PATHS).proxy);
});

test("a folder taken back changes the sandbox: the applet starts again without it", () => {
  const asked = manifest(["files.downloads", "notifications"]);
  const kept = asked.permissions.filter((each) => each.kind !== "files");
  const whole = sandboxPlan(asked, PATHS);
  const less = sandboxPlan(asked, PATHS, kept);
  expect(changeOf({ bwrap: JSON.stringify(whole.bwrap), plan: JSON.stringify(whole) }, less)).toBe("restart");
  expect(changeOf({ bwrap: JSON.stringify(whole.bwrap), plan: JSON.stringify(whole) }, whole)).toBe("same");
  const notified = manifest(["notifications", "hardware.fans"]);
  const quiet = sandboxPlan(
    notified,
    PATHS,
    notified.permissions.filter((each) => each.kind !== "notifications"),
  );
  const full = sandboxPlan(notified, PATHS);
  expect(changeOf({ bwrap: JSON.stringify(full.bwrap), plan: JSON.stringify(full) }, quiet)).toBe("proxies");
});
