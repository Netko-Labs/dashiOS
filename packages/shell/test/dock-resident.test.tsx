import { expect, test } from "bun:test";
import { Text } from "@mirinjs/metal";
import { passingRightClicks } from "../src/dock/lib/beneath.ts";
import { dockRenderer } from "../src/dock/lib/renderer.tsx";
import { DOCK_MOTION, Slide } from "../src/dock/lib/slide.tsx";
import { DOCK_DEFAULTS } from "../src/dock/settings.ts";
import { viewSurface } from "../src/dock/start.tsx";
import { fakeCompositor } from "./support/compositor.ts";
import { fakeHosts } from "./support/resident-host.ts";
import { fakeClockEachTest, settle } from "./support/time.ts";

fakeClockEachTest();

function setup() {
  const { hosts, spawn } = fakeHosts();
  const changes: unknown[] = [];
  const compositor = fakeCompositor(async (method, params) => {
    if (method === "session") return { waylandDisplay: "wayland-1", xwayland: "off", hiddenLayers: true, locked: false };
    if (method === "layer-visibility") changes.push(params);
    return {};
  });
  const renderer = dockRenderer(compositor, { spawn, supports: async () => true });
  return { hosts, changes, renderer };
}

const floating = { ...DOCK_DEFAULTS, autohide: true };
const window = { title: "Dock", width: 1, ...viewSurface("dock:float", "eDP-1") };

test("the floating Dock prepares on the edge and unmaps completely. Hiding and a host loss are distinct", async () => {
  const { hosts, changes, renderer } = setup();
  renderer.follow(floating);
  await settle();
  const host = hosts[0];
  if (!host) throw new Error("no Dock host");
  expect(host.windows).toBeEmpty();
  renderer.prepare(window);
  await settle();
  expect(host.windows[0]?.surface).toMatchObject({ layer: "top", namespace: "hidden:dashi.dock", exclusiveZone: 0, output: "eDP-1" });
  host.emit({ type: "frame", nodeId: "root" });
  await settle();
  expect(changes).toBeEmpty();
  let losses = 0;
  const dock = renderer.open(window, <Text>dock</Text>, () => losses++);
  await settle();
  host.paint();
  await settle();
  dock.close();
  dock.close();
  await settle();
  expect(losses).toBe(0);
  expect(host.lines.at(-1)).toContain('"children":[]');
  expect(changes).toEqual([true, false].map((visible) => ({ namespace: "dashi.dock", visible })));
  renderer.open(window, <Text>dock again</Text>, () => losses++);
  await settle();
  host.paint();
  await settle();
  expect(host.windows).toHaveLength(1);
  host.die();
  expect(losses).toBe(1);
  renderer.stop();
  await settle(2000);
  expect(hosts).toHaveLength(1);
});

test("the fixed and disabled Dock keep no spare. A floating taskbar uses its own placement", async () => {
  const { hosts, renderer } = setup();
  renderer.follow(DOCK_DEFAULTS);
  await settle();
  renderer.follow({ ...floating, visible: false });
  await settle();
  expect(hosts).toBeEmpty();
  renderer.follow({ ...floating, style: "taskbar" });
  await settle();
  const taskbar = { title: "Dock", width: 1, ...viewSurface("taskbar:float", "HDMI-A-1") };
  renderer.prepare(taskbar);
  await settle();
  expect(hosts[0]?.windows[0]?.surface).toMatchObject({ output: "HDMI-A-1", margin: { bottom: 0 } });
  renderer.follow(DOCK_DEFAULTS);
  await settle(400);
  expect(hosts[0]?.lines.at(-1)).toBe("close");
  renderer.stop();
});

test("a delayed tick draws the Dock at its current position on the curve, including the end of the exit", async () => {
  let now = 100;
  const slide = new Slide(
    1,
    () => false,
    () => now,
  );
  slide.show();
  now += DOCK_MOTION.showMs;
  await settle(16);
  expect(slide.position).toBe(0);
  expect(slide.getSnapshot().rise).toBeCloseTo(DOCK_MOTION.showMs / DOCK_MOTION.entranceMs);
  slide.hide();
  now += DOCK_MOTION.hideMs;
  await settle(16);
  expect(slide.position).toBe(1);
  expect(slide.settled).toBe(true);
  slide.close();
});

test("only a visible Dock hears a menu's passed right click, including after reuse", async () => {
  const { hosts, renderer } = setup();
  let bound = false;
  let click: (x: number, fromBottom: number) => void = () => {};
  const beneath = passingRightClicks(
    {
      setBeneath(_output, pass) {
        bound = true;
        click = pass;
        return () => {
          bound = false;
        };
      },
    },
    "eDP-1",
    120,
    8,
  );
  renderer.follow(floating);
  await settle();
  const host = hosts[0];
  if (!host) throw new Error("no Dock host");
  renderer.prepare(window);
  await settle();
  host.emit({ type: "frame", nodeId: "root" });
  await settle();
  for (const x of [400, 500]) {
    const dock = renderer.open(window, <Text>Dock</Text>, () => {}, beneath);
    await settle();
    expect(bound).toBe(true);
    click(123, 40);
    host.paint();
    await settle();
    click(x, 40);
    if (x === 400) dock.close();
    else host.die();
    expect(bound).toBe(false);
    click(456, 40);
    await settle();
  }
  expect(host.simulated).toEqual([400, 500].map((x) => ({ kind: "contextmenu", x, y: 88 })));
  renderer.stop();
});
