/**
 * The agents' panel as a list with keys (D1131): a turn waiting on the person first, folded with its connection,
 * Done ↩; the head's "N running · N need you" and ⌥❖A; ⌥1–⌥9 on the rows; ↑ ↓ move the keys' ring, ↩ and a row's ⌥
 * key do its way on, ⌫ stops it, Esc closes; ⌥❖A opens it from anywhere.
 */

import { describe, expect, test } from "bun:test";
import { type NativeEvent, type NativeTransport, render } from "@mirinjs/metal";
import { commandActions } from "../src/actions/lib/sources/commands.ts";
import { AgentRuns } from "../src/agents/handoff/store.ts";
import type { AgentInfo, Turn } from "../src/agents/index.ts";
import { mergeAgents } from "../src/agents/mark.ts";
import { AgentsPanel, type PanelActions } from "../src/agents-panel/agents-panel.tsx";
import { firstFocus, PANEL_KEY, panelKey, panelRows, panelSummary, rowKey } from "../src/agents-panel/lib/panel-list.ts";
import { actOn, stopRow } from "../src/agents-panel/lib/row-acts.ts";
import { KEYMAP } from "../src/keymap/keymap.ts";
import { settle } from "./support/time.ts";

const connection = (id: number, extra: Partial<AgentInfo> = {}): AgentInfo => ({
  id,
  name: "Remote agent",
  status: "Taking a screenshot",
  scopes: [],
  remote: true,
  claims: "claude-ai",
  harness: null,
  since: id,
  acted: 1,
  ...extra,
});
const turn = (agent: number): Turn => ({
  agent,
  who: { name: "Remote agent", detail: "", claims: null, remote: true },
  reason: "choose where the tram map goes",
  window: 4,
  where: "Files",
});
const runsWith = (...ids: string[]) => {
  const store = new AgentRuns({ now: () => 0 });
  for (const id of ids) store.start({ id, request: "Find flights to Lisbon", harness: "claude-code", harnessName: "Claude Code", started: 1 });
  return store;
};

describe("the list", () => {
  test("a turn comes first, its connection folded into it; then tasks, the agents, the ended runs", () => {
    const store = runsWith("r1");
    const entries = mergeAgents([connection(3, { status: "Working" }), connection(5)], store.getSnapshot());
    const rows = panelRows({ turns: [turn(3)], tasks: [], entries, ended: [] });
    // At work, newest first: the connection (since 5) before the run (started at 1).
    expect(rows.map((row) => row.id)).toEqual(["turn:3", "agent:5", "run:r1"]);
    expect(rows[0]?.kind === "turn" && rows[0].entry?.key).toBe("agent:3");
    expect([0, 8, 9].map(rowKey)).toEqual(["⌥1", "⌥9", null]);
  });

  test("the head counts what runs and what needs the person", () => {
    const store = runsWith("r1");
    const entries = mergeAgents([connection(5)], store.getSnapshot());
    expect(panelSummary(panelRows({ turns: [turn(3)], tasks: [], entries, ended: [] }))).toBe("2 running · 1 needs you");
    expect(panelSummary(panelRows({ turns: [turn(3), turn(4)], tasks: [], entries: [], ended: [] }))).toBe("2 need you");
    expect(panelSummary([])).toBe("None running");
    expect(PANEL_KEY).toBe("⌥❖A");
  });

  test("the keys: arrows move, Return and a row's ⌥ key act, Backspace stops, Esc closes; other chords are the app's", () => {
    const key = (name: string, mods: Partial<{ alt: boolean; ctrl: boolean; meta: boolean }> = {}) =>
      panelKey({ key: name, alt: false, ctrl: false, meta: false, ...mods });
    expect(key("down")).toEqual({ kind: "move", by: 1 });
    expect(key("up")).toEqual({ kind: "move", by: -1 });
    expect(key("enter")).toEqual({ kind: "act", index: null });
    expect(key("3", { alt: true })).toEqual({ kind: "act", index: 2 });
    expect(key("0", { alt: true })).toBeNull();
    expect(key("backspace")).toEqual({ kind: "stop" });
    expect(key("escape")).toEqual({ kind: "close" });
    expect(key("1", { ctrl: true })).toBeNull();
    expect(key("x")).toBeNull();
  });

  test("the keys start on the row the panel was opened at", () => {
    const store = runsWith("r1", "r2");
    const rows = panelRows({ turns: [], tasks: [], entries: mergeAgents([], store.getSnapshot()), ended: [] });
    expect(firstFocus(rows, "r1")).toBe(rows.findIndex((row) => row.id === "run:r1"));
    expect(firstFocus(rows, null)).toBe(0);
    expect(firstFocus(rows, "gone")).toBe(0);
  });

  test("what a row's way on and its stop do", () => {
    const done: string[] = [];
    const actions: PanelActions = {
      answer() {},
      stop: (run) => done.push(`stop run ${run}`),
      show: (run) => done.push(`show ${run}`),
      undo() {},
      stopAgent: (id) => done.push(`stop agent ${id}`),
      showSpace: (space) => done.push(`space ${space}`),
      stopAll() {},
      turnDone: (agent) => done.push(`done ${agent}`),
    };
    const store = runsWith("r1");
    const entries = mergeAgents([connection(5, { space: 2 })], store.getSnapshot());
    const rows = panelRows({ turns: [turn(3)], tasks: [], entries, ended: [] });
    for (const row of rows) {
      actOn(row, actions, null);
      stopRow(row, actions, null);
    }
    expect(done).toEqual(["done 3", "stop agent 3", "space 2", "stop agent 5", "show r1", "stop run r1"]);
  });
});

describe("the panel", () => {
  const host = () => {
    const trees: string[] = [];
    const listeners: ((event: NativeEvent) => void)[] = [];
    const transport: NativeTransport = {
      send: (tree) => void trees.push(tree),
      onEvent: (listener) => void listeners.push(listener),
      onClose() {},
      simulate() {},
      close() {},
    };
    const emit = (event: NativeEvent): void => {
      for (const listener of listeners) listener(event);
    };
    return { trees, transport, emit };
  };

  test("its head, a turn's row with Done ↩, keys on the other rows; ↓ moves the ring, ⌥1 is Done, Esc closes", async () => {
    const { trees, transport, emit } = host();
    const done: string[] = [];
    const waiting = [turn(3)];
    const turns = { subscribe: () => () => {}, getSnapshot: () => waiting };
    const actions: PanelActions = {
      answer() {},
      stop() {},
      show() {},
      undo() {},
      stopAgent: (id) => done.push(`stop ${id}`),
      stopAll() {},
      turnDone: (agent) => done.push(`done ${agent}`),
      turns,
    };
    const connected = [connection(3), connection(5)];
    const agents = { subscribe: () => () => {}, getSnapshot: () => connected };
    let closed = false;
    const root = render(
      <AgentsPanel runs={runsWith()} agents={agents} right={1000} focus={null} actions={actions} onClose={() => void (closed = true)} />,
      transport,
    );
    await settle();
    const tree = trees.at(-1) ?? "";
    expect(tree).toContain("Agents");
    expect(tree).toContain("1 running · 1 needs you");
    expect(tree).toContain("Your turn: choose where the tram map goes");
    expect(tree).toContain("Files · paused until you answer");
    expect(root.nodeId("agents-turn-done:3")).toBeDefined();
    expect(root.nodeId("agents-key")).toBeDefined();
    // The connection folded into the turn has no row of its own; the other's row has its key.
    expect(root.nodeId("agents-row:3")).toBeUndefined();
    expect(root.nodeId("agents-row:5")).toBeDefined();
    expect(tree).toContain('"2"');
    const panel = root.nodeId("agents-panel");
    if (!panel) throw new Error("no panel");
    const key = (name: string, alt = false) =>
      emit({ type: "windowkey", nodeId: panel, key: name, ctrl: false, alt, shift: false, meta: false, repeat: false });
    key("down");
    key("backspace");
    key("1", true);
    key("escape");
    await settle();
    expect(done).toEqual(["stop 5", "done 3"]);
    expect(closed).toBe(true);
    root.unmount();
  });

  test("⌥❖A opens it from anywhere: the keymap binds dashi://dashi/agents, the Agents command", () => {
    const rule = KEYMAP.rules.find((each) => each.when === "super+alt+a");
    expect(rule?.bind).toBe("dashi://dashi/agents");
    // Before the reserved ⌥❖ chords, which would swallow it.
    expect(KEYMAP.rules.indexOf(rule ?? KEYMAP.rules[0]!)).toBeLessThan(KEYMAP.rules.findIndex((each) => each.when === "super+alt+*"));
    const agents = commandActions(async () => {}, KEYMAP).find((action) => action.address === "dashi://dashi/agents");
    expect(agents).toMatchObject({ title: "Agents", shortcut: "⌥❖A", kind: "open" });
  });
});
