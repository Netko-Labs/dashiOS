import { expect, test } from "bun:test";
import { type AppletShellMessage, parseAppletMessage, parseAppletShellMessage } from "@dashi/applet";
import { AppletPower } from "../src/applets/index.ts";
import type { GraphicsSnapshot } from "../src/graphics/index.ts";
import { KeyboardIdle } from "../src/laptop/index.ts";

test("the applet reports only graphics status, refreshes the blockers and checks permission again before switching", async () => {
  const endpoint = new AppletPower();
  const state: GraphicsSnapshot = {
    hasCard: true,
    switchable: true,
    choice: "automatic",
    mode: "hybrid",
    decision: null,
    holders: [],
    power: "active",
    lost: null,
    cards: [],
    allowed: [],
  };
  const changes: string[] = [];
  let screen = true;
  let permitted = true;
  const ask = () => endpoint.laptop.act({ type: "laptop", graphics: "integrated" }, () => permitted);
  const graphics = {
    getSnapshot: () => state,
    subscribe: () => () => {},
    choose: (choice: string) => {
      changes.push(choice);
    },
    refresh: async () => {
      state.cardDisplay = screen;
    },
  };
  endpoint.connect(null, null, { graphics, open: (pane) => changes.push(pane) });
  expect(endpoint.laptop.info()).toEqual({ choice: "automatic", current: "hybrid", switchable: true, status: "awake", inUse: false, display: true });
  expect(await ask()).toContain("Disconnect");
  screen = false;
  const pending = ask();
  permitted = false;
  expect(await pending).toContain("unavailable");
  expect(changes).toHaveLength(0);
  permitted = true;
  expect(await ask()).toBeNull();
  expect(await endpoint.laptop.act({ type: "laptop", pane: "displays" }, () => true)).toBeNull();
  expect(await endpoint.laptop.act({ type: "laptop", pane: "updates" }, () => false)).toContain("unavailable");
  expect(await endpoint.laptop.act({ type: "laptop", pane: "updates" }, () => true)).toBeNull();
  expect(changes).toEqual(["integrated", "displays", "updates"]);
  state.switchable = false;
  expect(await ask()).toContain("unavailable");
  endpoint.connect(null);
  expect(endpoint.laptop.info()).toBeUndefined();
});

test("laptop requests can only open named settings panes or pick an existing graphics mode", () => {
  const parse = (body: object, version = 8) => parseAppletMessage(JSON.stringify({ type: "laptop", ...body }), undefined, version);
  expect(parse({ pane: "keyboard" })).toHaveProperty("pane");
  expect(parse({ graphics: "smart" })).toHaveProperty("graphics");
  expect(parse({ refresh: "fast" })).toHaveProperty("refresh");
  expect(parse({ refresh: "battery" }, 7)).toHaveProperty("error");
  expect(parse({ graphics: "smart" }, 7)).toHaveProperty("error");
  for (const body of [
    { pane: "secrets" },
    { refresh: 165000 },
    { refresh: "fast", output: "DP-2" },
    { graphics: "ultimate" },
    { graphics: "hybrid", pane: "mouse" },
    { graphics: "integrated", kill: true },
    { url: "file:///etc" },
  ])
    expect(parse(body)).toHaveProperty("error");
  const current = {
    type: "power",
    choice: "automatic",
    automatic: true,
    available: ["balanced"],
    mode: "balanced",
    why: null,
    failed: false,
  } satisfies AppletShellMessage;
  expect(parseAppletShellMessage(JSON.stringify({ ...current, recipeRevision: 4, graphics: { name: "Steam" } }))).toEqual({ ...current, recipeRevision: 4 });
});

test("an idle keyboard remembers its level, keeps manual changes and handles input during the write", async () => {
  let level = 2;
  const sent: number[] = [];
  const idle = new KeyboardIdle({
    knob: () => ({ value: level }),
    set: async (_name, value) => {
      await Promise.resolve();
      level = Number(value);
      sent.push(level);
      return true;
    },
  });
  const dim = idle.setIdle(true);
  await idle.setIdle(false);
  await dim;
  expect(sent).toEqual([0, 2]);
  await idle.setIdle(true);
  level = 1;
  await idle.setIdle(false);
  expect(level).toBe(1);
  level = 0;
  await idle.setIdle(true);
  await idle.setIdle(false);
  expect(sent).toEqual([0, 2, 0]);
});
