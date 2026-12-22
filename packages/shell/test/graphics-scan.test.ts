import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readCardPower, readCardScreens } from "../src/graphics/card.ts";
import { readCardWatts } from "../src/graphics/holders.ts";
import { type CardwireMode, type GraphicsBackend, type GraphicsCard, GraphicsController } from "../src/graphics/index.ts";
import type { ProcessFds } from "../src/shared/processes/index.ts";
import { fakeClockEachTest, flush, settle } from "./support/time.ts";

fakeClockEachTest();

const card: GraphicsCard = { name: "card1", driver: "nvidia", pci: "0000:01:00.0", port: null, nodes: ["/dev/dri/renderD129"], screens: [] };
const player = { pid: 70, comm: "player", links: card.nodes };

function setup() {
  const state = { mode: "hybrid" as CardwireMode, screens: [] as string[] | null, scans: 0, read: async (): Promise<ProcessFds[]> => [] };
  const signalled: number[] = [];
  const changes: CardwireMode[] = [];
  const backend: GraphicsBackend = {
    mode: async () => state.mode,
    setMode: async (mode) => {
      changes.push(mode);
      state.mode = mode;
      return true;
    },
    gpus: async () => [],
    holders: async () => [],
    allowed: async () => [],
    onModeChanged: () => () => {},
    takeOver: async () => {},
  };
  const controller = new GraphicsController({
    card,
    backend,
    processes: (nodes) => {
      expect(nodes).toEqual(card.nodes);
      state.scans++;
      return state.read();
    },
    choice: () => "automatic",
    saveChoice() {},
    power: () => "active",
    cardWatts: () => null,
    screens: () => state.screens,
    appOf: (pid) => (pid === 44 ? "Browser" : null),
    signal: ({ pid }) => void signalled.push(pid),
  });
  return { controller, state, changes, signalled };
}

test("a burst while reading triggers one follow-up and the superseded scan cannot switch off a busy card", async () => {
  const { controller, state, changes } = setup();
  await controller.start();
  const stale = Promise.withResolvers<ProcessFds[]>();
  state.read = () => stale.promise;
  const first = controller.refresh();
  controller.setPlugged(false);
  for (let i = 0; i < 20; i++) expect(controller.refresh()).toBe(first);
  expect(state.scans).toBe(2);
  expect(changes).toEqual([]);
  state.read = async () => [player];
  stale.resolve([]);
  await first;
  expect(state.scans).toBe(3);
  expect(changes).toEqual([]);
  expect(controller.getSnapshot().decision?.waitingFor).toEqual(["player"]);
  controller.close();
});

test("a failed scan is neither an idle GPU nor permission to signal. A later successful scan can switch", async () => {
  const { controller, state, changes, signalled } = setup();
  await controller.start();
  state.read = async () => {
    throw new Error("worker stopped");
  };
  controller.setPlugged(false);
  await flush();
  await controller.quit();
  expect(changes).toEqual([]);
  expect(signalled).toEqual([]);
  state.read = async () => [];
  await controller.refresh();
  expect(changes).toEqual(["integrated"]);
  controller.close();
});

test("closing during a scan discards late reads and quit requests and leaves no timers", async () => {
  const { controller, state, signalled, changes } = setup();
  await controller.start();
  const before = controller.getSnapshot();
  const pending = Promise.withResolvers<ProcessFds[]>();
  state.read = () => pending.promise;
  const scan = controller.refresh();
  const quit = controller.quit();
  expect(state.scans).toBe(3);
  controller.close();
  pending.resolve([player]);
  await Promise.all([scan, quit]);
  await settle(60_000);
  expect(state.scans).toBe(3);
  expect(signalled).toEqual([]);
  expect(changes).toEqual([]);
  expect(controller.getSnapshot()).toBe(before);
});

test("an unreadable port can't turn off the card, and Automatic waits for the last external screen", async () => {
  const { controller, state, changes } = setup();
  await controller.start();
  state.screens = null;
  controller.setPlugged(false);
  await flush();
  expect(changes).toEqual([]);
  state.screens = ["HDMI-A-1"];
  await controller.refresh();
  expect(changes).toEqual([]);
  expect(controller.getSnapshot().decision?.why).toContain("HDMI-A-1");
  state.screens = [];
  await controller.refresh();
  expect(changes).toEqual(["integrated"]);
  controller.close();
});

test("a helper belongs to its nearest window-owning parent from the scan, even when asking it to quit", async () => {
  const { controller, state, signalled } = setup();
  state.read = async () => [{ ...player, parents: [68, 44, 38] }];
  await controller.start();
  expect(controller.getSnapshot().holders[0]?.name).toBe("Browser");
  await controller.quit("Browser");
  expect(signalled).toEqual([70]);
  controller.close();
});

test("only the card's own connected external ports count, with live power and hwmon readings", async () => {
  const root = mkdtempSync(join(tmpdir(), "dashi-card-"));
  try {
    for (const name of [card.name, "card1-DP-1", "card1-HDMI-A-2", "card1-eDP-1", "card0-HDMI-A-1"]) {
      mkdirSync(join(root, name));
      writeFileSync(join(root, name, "status"), name === "card1-DP-1" ? "disconnected" : "connected\n");
    }
    mkdirSync(join(root, card.pci, "power"), { recursive: true });
    writeFileSync(join(root, card.pci, "power", "runtime_status"), "suspended\n");
    mkdirSync(join(root, card.pci, "hwmon", "hwmon2"), { recursive: true });
    writeFileSync(join(root, card.pci, "hwmon", "hwmon2", "power1_input"), "8533000\n");
    expect(await readCardPower(card.pci, root)).toBe("suspended");
    expect(await readCardWatts(card.pci, root)).toBe(8.5);
    expect(await readCardScreens(card, root)).toEqual(["HDMI-A-2"]);
    mkdirSync(join(root, "card1-DP-2"));
    expect(await readCardScreens(card, root)).toBeNull();
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
