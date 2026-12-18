import { afterEach, expect, test } from "bun:test";
import type { Outcome } from "../src/actions/types.ts";
import { ANSWERERS } from "../src/agents/ask/answerer.ts";
import type { HistoryEntry } from "../src/agents/ask/history.ts";
import type { NowItem } from "../src/agents/ask/now.ts";
import { LAUNCHER_RULES } from "../src/launcher/keys.ts";
import { ASK_ROW, agentVerbs, firstChoice, readsLikeSentence, SET_UP_ROW, withAgents } from "../src/launcher/lib/agents/agent-rows.ts";
import type { Section } from "../src/launcher/sections.ts";
import type { LauncherAgents, LauncherAgentsSnapshot } from "../src/launcher/types.ts";
import { app, mount, unmountLauncher } from "./launcher-harness.tsx";

afterEach(unmountLauncher);

const LOCAL: Section[] = [
  { id: "results", rows: [{ id: "entry:app.terminal", title: "Terminal", kind: "App", icon: { image: "/t.svg" }, action: { kind: "type", query: "" } }] },
];
const snap = (over: Partial<LauncherAgentsSnapshot> = {}): LauncherAgentsSnapshot => ({
  answerer: ANSWERERS.claude,
  unset: false,
  now: [],
  tasks: [],
  ...over,
});
const ids = (sections: readonly Section[]) => sections.flatMap((section) => section.rows.map((row) => row.id));
const input = (query: string, snapshot: LauncherAgentsSnapshot | null, tabbed = false) => ({ query, allApps: false, snapshot, tabbed, now: 1000 });

test("a sentence: three words or more, a verb first, or a question; never a name", () => {
  for (const words of ["dark mode and hide the dock", "turn on dark mode", "mute it", "why is it slow?"]) expect(readsLikeSentence(words)).toBe(true);
  for (const words of ["ter", "dark mode", "wi-fi", "?"]) expect(readsLikeSentence(words)).toBe(false);
  // Three words that are a sum get their answer, not an Ask.
  const sum: Section[] = [
    { id: "results", rows: [{ id: "answer", title: "12", kind: "Answer", icon: { image: "/c.svg" }, action: { kind: "copy", text: "12" } }] },
  ];
  expect(ids(withAgents(sum, input("15% of 80", snap())))).toEqual(["answer"]);
  // ⇥ asks about the words, whatever they are: Ask leads.
  expect(ids(withAgents(sum, input("15% of 80", snap(), true)))).toEqual([ASK_ROW, "answer"]);
});

test("a sentence asks Dashi first, with ↩; two words with a verb ask first only when nothing here matched (D261, D1132)", () => {
  expect(ids(withAgents(LOCAL, input("ter", snap())))).toEqual(["entry:app.terminal"]);
  expect(ids(withAgents(LOCAL, input("dark mode", snap())))).toEqual(["entry:app.terminal"]);
  const sentence = withAgents(LOCAL, input("dark mode and hide the dock", snap()));
  expect(ids(sentence)).toEqual([ASK_ROW, "entry:app.terminal"]);
  expect(sentence[0]?.rows[0]).toMatchObject({ title: "Ask Dashi", detail: "“dark mode and hide the dock”", kind: "Claude", agent: "ask", shortcut: "↩" });
  expect(ids(withAgents(LOCAL, input("mute it", snap())))).toEqual(["entry:app.terminal", ASK_ROW]);
  expect(ids(withAgents([], input("mute it", snap())))).toEqual([ASK_ROW]);
  const named = withAgents(LOCAL, { ...input("ter", snap({ answerer: ANSWERERS.local }), true), model: "Local model · qwen3:8b" })[0]?.rows[0];
  expect(named).toMatchObject({ detail: "“ter” · Local model · qwen3:8b", kind: "" });
});

test("under a leading Ask: no “Nothing called …”, the web's search is ❖↩ and the files' ⌥↩, from Ask's row too (D1132)", () => {
  const web = { address: "dashi://quicklinks/web", title: "Search the Web" } as never;
  const nothing: Section[] = [
    {
      id: "nothing",
      title: "Nothing called “what is on my calendar tomorrow”",
      rows: [
        {
          id: "fallback:dashi://quicklinks/web",
          title: "Search the Web",
          kind: "Quicklink",
          icon: { glyph: "" },
          action: { kind: "run-args", action: web, args: { query: "q" } },
        },
        { id: "search-files", title: "Search files for “q”", kind: "Files", icon: { glyph: "" }, action: { kind: "search-files", query: "q" } },
      ],
    },
  ];
  const sections = withAgents(nothing, input("what is on my calendar tomorrow", snap()));
  expect(ids(sections)).toEqual([ASK_ROW, "fallback:dashi://quicklinks/web", "search-files"]);
  expect(sections[1]?.title).toBeUndefined();
  expect(sections[1]?.rows.map((row) => row.shortcut)).toEqual(["❖↩", "⌥↩"]);
  const ask = sections[0]?.rows[0];
  if (ask?.action.kind !== "agent") throw new Error("no Ask");
  expect(agentVerbs(ask.action.act).map((verb) => [verb.title, verb.key])).toEqual([
    ["Ask", "↩"],
    ["Search the Web", "❖↩"],
    ["Search Files", "⌥↩"],
  ]);
});

test("never picked: the Ask row says Dashi has no model yet, ↩ opens Settings; None hides Ask entirely (D1132)", () => {
  const unset = snap({ answerer: null, unset: true });
  expect(ids(withAgents([], input("what is on my calendar tomorrow", unset)))).toEqual([SET_UP_ROW]);
  const honest = withAgents([], input("what is on my calendar tomorrow", unset))[0]?.rows[0];
  expect(honest).toMatchObject({ title: "Ask Dashi", detail: "Dashi has no model yet · choose one in Settings", shortcut: "↩" });
  if (honest?.action.kind !== "agent") throw new Error("no row");
  expect(honest.action.act).toEqual({ kind: "set-up" });
  // Where something here answered, the honest row waits at the end; ⇥ brings it first.
  expect(ids(withAgents(LOCAL, input("dark mode and hide the dock", unset)))).toEqual(["entry:app.terminal", SET_UP_ROW]);
  expect(ids(withAgents(LOCAL, input("dark mode and hide the dock", unset, true)))).toEqual([SET_UP_ROW, "entry:app.terminal"]);
  const none = snap({ answerer: null, unset: false });
  expect(ids(withAgents(LOCAL, input("dark mode and hide the dock", none, true)))).toEqual(["entry:app.terminal"]);
  expect(ids(withAgents(LOCAL, input("dark mode and hide the dock", null, true)))).toEqual(["entry:app.terminal"]);
});

test("the selection with nothing held is the first row: a leading Ask is given", () => {
  expect(firstChoice([ASK_ROW])).toBe(ASK_ROW);
  expect(firstChoice(["search-files", ASK_ROW])).toBe("search-files");
  expect(firstChoice([])).toBeNull();
});

const turn: NowItem = { kind: "turn", agent: 2, name: "claude", reason: "enter the code from your bank", window: 7 };
const running: NowItem = { kind: "task", id: "ask-1", name: "Claude", status: "dark mode · 1 of 2", phase: "running" };

test("Open now sits on top of an empty launcher, at most three agents, each with a dot and Stop, over the windows (D1133)", () => {
  const now = withAgents(
    LOCAL,
    input("", snap({ now: [turn, running, { kind: "agent", id: 3, name: "codex", status: "Idle" }, { kind: "agent", id: 4, name: "x", status: "Idle" }] })),
  );
  expect(now[0]?.title).toBe("Open now");
  expect(now[0]?.rows.map((row) => [row.id, row.detail, row.agent, row.stop])).toEqual([
    ["now:turn:2", "Your turn: enter the code from your bank", "dot", true],
    ["now:task:ask-1", "dark mode · 1 of 2", "dot", true],
    ["now:agent:3", "Idle", "dot", true],
  ]);
  expect(withAgents(LOCAL, { ...input("", snap({ now: [turn] })), allApps: true })[0]?.id).toBe("results");
  // Enter on a Your turn goes to its window; Stop is there too.
  expect(agentVerbs({ kind: "now", item: turn }).map((verb) => verb.title)).toEqual(["Go to window", "Stop claude"]);
  // A plan (GPT by voice) has no view in the launcher any more: its row only stops it.
  expect(agentVerbs({ kind: "now", item: running }).map((verb) => verb.title)).toEqual(["Stop"]);
});

test("history lists what agents did, with Undo for a settings change", () => {
  const entry: HistoryEntry = {
    id: "ask-1.1",
    time: 400,
    who: "Claude",
    request: "dark mode",
    steps: [
      {
        title: "Turn Dark Mode on",
        outcome: "done",
        undo: { address: "dashi://tool/set-setting", args: { name: "dark_mode", value: false }, title: "Turn Dark Mode off" },
      },
    ],
    summary: "Turn Dark Mode on",
  };
  const sections = withAgents([{ id: "nothing", title: "Nothing called “history”", rows: [] }], { ...input("history", snap()), history: () => [entry] });
  expect(sections.map((section) => section.id)).toEqual(["history"]);
  expect(sections[0]?.rows[0]).toMatchObject({ title: "Claude: dark mode", detail: "Turn Dark Mode on · 10 min ago" });
  expect(agentVerbs({ kind: "history", entry }).map((verb) => verb.title)).toEqual(["Show in Settings", "Undo: Turn Dark Mode off"]);
});

test("⇥ is the launcher's while it is open, but ❖⇥ still switches apps", () => {
  const tab = LAUNCHER_RULES.find((rule) => rule.bind === "launcher-tab");
  expect(tab?.when).toBe("Tab|ISO_Left_Tab");
});

/** A store of the launcher's agents for the view: what it was asked, and a plan it hands back. */
function fakeAgents(snapshot: LauncherAgentsSnapshot): LauncherAgents & { asked: string[]; runs: string[]; set(next: LauncherAgentsSnapshot): void } {
  let current = snapshot;
  const listeners = new Set<() => void>();
  const asked: string[] = [];
  const runs: string[] = [];
  const done: Outcome = { ok: true, text: "" };
  return {
    asked,
    runs,
    set(next) {
      current = next;
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => current,
    ask(request) {
      asked.push(request);
      return "ask-1";
    },
    followUp: () => true,
    run: (task) => void runs.push(task),
    allowOnce: () => {},
    retry: () => {},
    undo: async () => done,
    entryOf: () => "ask-1.1",
    stop: () => {},
    goTo: async () => {},
    setUp: () => {},
    signIn: () => void runs.push("sign-in"),
    history: () => [],
  };
}

test("view: ter ↩ opens Terminal at once with an answerer set, and a sentence adds Ask last, unselected", async () => {
  const agents = fakeAgents(snap());
  const launcher = await mount({ entries: [app("Terminal")], agents }, ["entry:app.terminal", ASK_ROW]);
  await launcher.type("ter");
  expect(launcher.rows().ids).toEqual(["entry:app.terminal"]);
  await launcher.enter();
  expect(launcher.opened).toEqual(["Terminal"]);
  expect(agents.asked).toEqual([]);
});

test("view: a sentence's Ask leads and is the row chosen, so ↩ asks Dashi, not the web (D1132)", async () => {
  const agents = fakeAgents(snap());
  const typed: string[] = [];
  const view = { conversation: null, turns: [], working: false, background: false, waiting: null };
  const dashi = {
    subscribe: () => () => {},
    getSnapshot: () => view,
    type: (words: string) => typed.push(words) > 0,
    stop() {},
    keepWorking: () => false,
    reply: () => false,
    model: () => null,
    name: () => "Dashi",
    recent: () => [],
    openLink() {},
  };
  const launcher = await mount({ entries: [app("Terminal")], agents, dashi }, ["entry:app.terminal", ASK_ROW]);
  await launcher.type("what is on my calendar tomorrow");
  expect(launcher.rows().ids[0]).toBe(ASK_ROW);
  await launcher.enter();
  expect(typed).toEqual(["what is on my calendar tomorrow"]);
  expect(launcher.opened).toEqual([]);
});

test("the agents lead the windows' Open now, in one section (D1133)", () => {
  const windows: Section = {
    id: "now",
    title: "Open now",
    rows: [{ id: "open:4", title: "Terminal", detail: "~", kind: "Window", icon: { image: "/t.svg" }, action: { kind: "type", query: "" } }],
  };
  const sections = withAgents([windows, ...LOCAL], input("", snap({ now: [turn] })));
  expect(sections.map((section) => section.id)).toEqual(["now", "results"]);
  expect(sections[0]?.rows.map((row) => row.id)).toEqual(["now:turn:2", "open:4"]);
});
