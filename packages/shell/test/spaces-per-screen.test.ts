import { describe, expect, test } from "bun:test";
import type { SpaceRow, SpacesState } from "../src/spaces/index.ts";
import { parseSpaces, rowOf, rowOn, rowState, SwipeTracker, showsSpace } from "../src/spaces/index.ts";
import { joinPlan, newIndexOf, splitPlan } from "../src/spaces/lib/layout.ts";
import { type RowController, RowDesktops } from "../src/spaces/lib/row-desktops.ts";
import type { Desktops } from "../src/spaces/lib/state.ts";

// Two screens, each with its own Desktops (decisions.md D1640): the laptop's
// Spaces 0 and 1 (showing 1), the external screen's 2 and 3 (showing 2).
const ROWS: SpaceRow[] = [
  { screen: "eDP-1", spaces: [0, 1], current: 1 },
  { screen: "DP-1", spaces: [2, 3], current: 2 },
];
const TWO: SpacesState = { count: 4, current: 1, rows: ROWS };

describe("each screen's own Desktops", () => {
  test("the answer's rows are read, and an old compositor's answer is one shared row", () => {
    expect(parseSpaces({ count: 4, current: 1, rows: ROWS })).toEqual(TWO);
    expect(parseSpaces({ count: 3, current: 0 })).toEqual({ count: 3, current: 0 });
    // A row that names a Space past the count, or shows one it does not hold, is refused.
    expect(parseSpaces({ count: 2, current: 0, rows: [{ screen: null, spaces: [0, 2], current: 0 }] })).toBeNull();
    expect(parseSpaces({ count: 2, current: 0, rows: [{ screen: null, spaces: [0], current: 1 }] })).toBeNull();
    // More than a row's 16 only with rows: every screen's together.
    expect(parseSpaces({ count: 20, current: 0 })).toBeNull();
    const many = Array.from({ length: 20 }, (_, index) => index);
    expect(parseSpaces({ count: 20, current: 0, rows: [{ screen: "eDP-1", spaces: many, current: 0 }] })?.count).toBe(20);
  });

  test("a screen shows its own row, else the shared one", () => {
    expect(rowOn(TWO, "DP-1").spaces).toEqual([2, 3]);
    expect(rowOn(TWO, "eDP-1").current).toBe(1);
    const shared: SpacesState = { count: 3, current: 2, rows: [{ screen: null, spaces: [0, 1, 2], current: 2 }] };
    expect(rowOn(shared, "HDMI-A-1").spaces).toEqual([0, 1, 2]);
    expect(rowOn({ count: 2, current: 1 }, undefined)).toEqual({ screen: null, spaces: [0, 1], current: 1 });
  });

  test("a Space shows when its row shows it, on any screen", () => {
    expect(showsSpace(TWO, 1)).toBe(true);
    expect(showsSpace(TWO, 2)).toBe(true);
    expect(showsSpace(TWO, 0)).toBe(false);
    expect(rowOf(TWO, 3)?.screen).toBe("DP-1");
  });

  test("the keys and a swipe see a row as if it were every Desktop", () => {
    expect(rowState({ screen: "DP-1", spaces: [2, 3], current: 3 })).toEqual({ count: 2, current: 1 });
  });
});

describe("turning the setting on or off", () => {
  test("split: every screen gets the Desktops, a full-screen Desktop only its window's screen", () => {
    // Desktop 1, window 7's full-screen Desktop, Desktop 2, named "Mail".
    const plan = splitPlan(3, [null, 7, null], [null, "Mail"], ["eDP-1", "DP-1"], (window) => (window === 7 ? "DP-1" : undefined));
    expect(plan.spaces).toEqual([
      { from: [0], screen: "eDP-1" },
      { from: [2], screen: "eDP-1" },
      { from: [0], screen: "DP-1" },
      { from: [1], screen: "DP-1" },
      { from: [2], screen: "DP-1" },
    ]);
    expect(plan.slots).toEqual([null, null, null, 7, null]);
    expect(plan.names).toEqual([null, "Mail", null, "Mail"]);
    expect(newIndexOf(plan, 1)).toBe(3);
  });

  test("join: Desktop by Desktop, a full-screen Desktop after the one it came from, the first name kept", () => {
    const rows: SpaceRow[] = [
      { screen: "eDP-1", spaces: [0, 1, 2], current: 0 },
      { screen: "DP-1", spaces: [3, 4], current: 3 },
    ];
    // Window 9 is full screen after the laptop's Desktop 1.
    const plan = joinPlan(rows, [null, 9, null, null, null], [null, "Code", "Notes", null]);
    expect(plan.spaces).toEqual([
      { from: [0, 3], screen: null },
      { from: [1], screen: null },
      { from: [2, 4], screen: null },
    ]);
    expect(plan.slots).toEqual([null, 9, null]);
    expect(plan.names).toEqual(["Notes", "Code"]);
  });

  test("join with one screen longer: its extra Desktops come last", () => {
    const rows: SpaceRow[] = [
      { screen: "eDP-1", spaces: [0], current: 0 },
      { screen: "DP-1", spaces: [1, 2], current: 1 },
    ];
    expect(joinPlan(rows, [null, null, null], []).spaces).toEqual([
      { from: [0, 1], screen: null },
      { from: [2], screen: null },
    ]);
  });
});

describe("a screen's row in Mission Control", () => {
  const all: Desktops = { ...TWO, names: [], labels: ["Desktop 1", "Desktop 2", "Desktop 1", "Desktop 2"], fullscreen: [null, null, null, 5] };
  const calls: unknown[][] = [];
  const controller: RowController = {
    getSnapshot: () => all,
    subscribe: () => () => undefined,
    rows: ROWS,
    switchTo: async (space) => void calls.push(["switch", space]),
    add: async (screen) => {
      calls.push(["add", screen]);
      return null;
    },
    remove: async (space) => void calls.push(["remove", space]),
    rename: (space, text) => void calls.push(["rename", space, text]),
    move: async (window, space, screen) => void calls.push(["move", window, space, screen]),
    relabel: async () => undefined,
  };

  test("is the screen's Desktops, its own Desktop 1 first, and acts on the Spaces they are", async () => {
    const row = new RowDesktops(controller, "DP-1");
    const snapshot = row.getSnapshot();
    expect(snapshot.count).toBe(2);
    expect(snapshot.current).toBe(0);
    expect(snapshot.fullscreen).toEqual([null, 5]);
    expect(row.getSnapshot()).toBe(snapshot);
    await row.switchTo(1);
    await row.add();
    row.rename(0, "Music");
    await row.move(11, 1);
    expect(calls).toEqual([
      ["switch", 3],
      ["add", "DP-1"],
      ["rename", 2, "Music"],
      ["move", 11, 3, "DP-1"],
    ]);
  });

  test("the shared row is every Desktop", () => {
    expect(new RowDesktops(controller, null).getSnapshot()).toBe(all);
  });
});

describe("a swipe on the screen the pointer is on", () => {
  test("goes within that screen's row, once it is known, until it has a direction", () => {
    const swipe = new SwipeTracker();
    swipe.begin({ count: 4, current: 1 });
    expect(swipe.rebase(rowState(rowOn(TWO, "DP-1")))).toBe(true);
    // DP-1 shows its first Desktop: fingers to the right have nowhere to go.
    expect(swipe.update(40, 0)).toEqual({ kind: "none" });
    swipe.begin(rowState(rowOn(TWO, "DP-1")));
    expect(swipe.update(-40, 0)).toMatchObject({ kind: "space-hold", target: 1 });
    expect(swipe.rebase({ count: 4, current: 3 })).toBe(false);
  });
});
