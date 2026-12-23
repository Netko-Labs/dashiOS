import { expect, test } from "bun:test";
import { Text } from "@mirinjs/metal";
import { menuSurface } from "../src/menus/lib/surface.tsx";
import { fakeCompositor } from "./support/compositor.ts";
import { fakeHosts } from "./support/resident-host.ts";
import { fakeClockEachTest, settle } from "./support/time.ts";

fakeClockEachTest();

function setup(hiddenLayers = true) {
  const { hosts, spawn } = fakeHosts();
  const changes: unknown[] = [];
  const compositor = fakeCompositor(async (method, params) => {
    if (method === "session") return { waylandDisplay: "wayland-1", xwayland: "off", hiddenLayers, locked: false };
    if (method === "layer-visibility") changes.push(params);
    return {};
  });
  const bar = { output: "HDMI-A-1", appName: "Terminal", stops: [] };
  const surface = menuSurface(compositor, () => bar, { spawn, supports: async () => true });
  return { hosts, changes, surface };
}

test("a menu prepares on the bar's screen, then any popover can use it without reusing the previous tree", async () => {
  const { hosts, changes, surface } = setup();
  await settle(8100);
  const host = hosts[0];
  if (!host) throw new Error("no menu host");
  expect(host.windows[0]?.surface).toMatchObject({ namespace: "hidden:dashi.popover", output: "HDMI-A-1" });
  host.emit({ type: "frame", nodeId: "root" });
  await settle();
  expect(host.lines.at(-1)).toContain('"children":[]');
  expect(changes).toBeEmpty();
  let closed = 0;
  for (const label of ["Control Center", "Terminal's File menu"]) {
    const handle = surface.open(<Text>{label}</Text>, () => closed++, "HDMI-A-1");
    await settle();
    expect(host.lines.at(-1)).toContain(label);
    host.paint();
    await settle();
    handle.close();
    handle.close();
    await settle();
    expect(host.lines.at(-1)).not.toContain(label);
  }
  expect(host.windows).toHaveLength(1);
  expect(changes).toEqual([true, false, true, false].map((visible) => ({ namespace: "dashi.popover", visible })));
  expect(closed).toBe(2);
  surface.stop();
  expect(host.lines.at(-1)).toBe("close");
});

test("no extra menu process on an older compositor or after shutdown", async () => {
  const old = setup(false);
  const ended = setup();
  ended.surface.stop();
  await settle(10000);
  expect([...old.hosts, ...ended.hosts]).toBeEmpty();
  old.surface.stop();
});
