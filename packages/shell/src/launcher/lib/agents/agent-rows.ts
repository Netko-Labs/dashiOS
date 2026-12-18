/**
 * Agents in the launcher, as rows (docs/betterments.html, "Agents in the
 * launcher", recommendation B everywhere). Pure: the launcher draws them,
 * the tests read them.
 *
 * - The rows the ranking found never wait for anything. One Ask Dashi row
 *   (decisions.md D261: one path, no plan, no hand-off rows), for a sentence
 *   (three or more words, a verb first, or a "?") or after ⇥. A sentence
 *   asks Dashi first (D1132): its row leads and is selected, ↩ asks, and
 *   the web's search is ❖↩ and the files' ⌥↩, both from the Ask row and on
 *   their own rows under it; "Nothing called …" is not said, since Dashi
 *   answers. Two words with a verb first ("mute it") ask first only when
 *   nothing here matched; else their matches lead and Ask is last. It says
 *   what answers.
 * - With nothing picked yet, the Ask row says so, honestly: "Dashi has no
 *   model yet", and ↩ opens Settings › Agents to choose one (first only
 *   when nothing here matched). "None" chosen hides Ask altogether.
 * - An empty launcher shows "Open now" on top: a "Your turn" first, then the
 *   launcher's tasks, then connected agents, each with a dot and Stop, then
 *   the open windows (rows.ts; D1133).
 * - "history" lists what agents did, grouped by task.
 */

import { type AnswererInfo, ago, type HistoryEntry, type NowItem } from "../../../agents/index.ts";
import { SPARKLE } from "../../../settings-app/glyphs.ts";
import { fold } from "../../ranking/fold.ts";
import type { Row } from "../../row-model.ts";
import type { Section } from "../../sections.ts";
import type { LauncherAgentsSnapshot } from "../../types.ts";
import type { Hint, Verb } from "../../verbs.ts";
import type { AgentAct, AskAlso } from "./acts.ts";

/** Words that start a request rather than name a thing. */
const VERBS = new Set(
  "turn make set put open close hide show move switch start stop play pause mute unmute add create new join connect disconnect lock clear change find tile arrange quit enable disable remind schedule write send take go bring use help what how why when where who can could please".split(
    " ",
  ),
);

/** Whether the words read like a request to do something, not a name to find. */
export function readsLikeSentence(query: string): boolean {
  const text = query.trim();
  if (text.endsWith("?") && text.length > 1) return true;
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length >= 3) return true;
  return words.length === 2 && VERBS.has(fold(words[0] ?? ""));
}

export const ASK_ROW = "ask";
export const SET_UP_ROW = "set-up-agent";

const act = (value: AgentAct) => ({ kind: "agent" as const, act: value });

/** The Ask Dashi row: the persona's spark, the words, and what answers them; ↩ asks, and what `also` holds is ❖↩ and ⌥↩. */
export function askRow(query: string, answerer: AnswererInfo, model: string | null = null, name = "Dashi", also: AskAlso = {}): Row {
  return {
    id: ASK_ROW,
    title: `Ask ${name}`,
    detail: `“${query.trim()}”${model ? ` · ${model}` : ""}`,
    kind: model ? "" : answerer.name,
    icon: { glyph: SPARKLE },
    action: act({ kind: "ask", query: query.trim(), also }),
    agent: "ask",
    shortcut: "↩",
  };
}

/** Nothing picked to answer yet, said where Ask would be (D1132): ↩ opens Settings › Agents to choose one. */
export function noModelRow(name = "Dashi"): Row {
  return {
    id: SET_UP_ROW,
    title: `Ask ${name}`,
    detail: `${name} has no model yet · choose one in Settings`,
    kind: "",
    icon: { glyph: SPARKLE },
    action: act({ kind: "set-up" }),
    agent: "ask",
    shortcut: "↩",
  };
}

export function nowRow(item: NowItem): Row {
  const base = { icon: { glyph: SPARKLE }, agent: "dot" as const, stop: true as const, action: act({ kind: "now", item }) };
  switch (item.kind) {
    case "turn":
      return { ...base, id: `now:turn:${item.agent}`, title: item.name, detail: `Your turn: ${item.reason}`, kind: "Your turn" };
    case "task":
      return { ...base, id: `now:task:${item.id}`, title: item.name, detail: item.status, kind: "" };
    case "agent":
      return { ...base, id: `now:agent:${item.id}`, title: item.name, detail: item.status, kind: "" };
  }
}

export function historyRow(entry: HistoryEntry, now: number): Row {
  return {
    id: `history:${entry.id}`,
    title: entry.request ? `${entry.who}: ${entry.request}` : entry.who,
    detail: `${entry.summary} · ${ago(entry.time, now)}`,
    kind: entry.open ? "Connected" : "History",
    icon: { glyph: SPARKLE },
    action: act({ kind: "history", entry }),
  };
}

/** What "history" in the launcher answers to. */
export const isHistoryQuery = (query: string): boolean => ["history", "agent history", "agents history", "agent activity"].includes(fold(query));

/** "Now" rows an empty launcher shows at most, so Recent keeps its place. */
export const NOW_ROWS = 3;
/** History rows the launcher shows; Settings › Agents has the rest. */
export const HISTORY_ROWS = 5;

export interface AgentRowsInput {
  query: string;
  allApps: boolean;
  snapshot: LauncherAgentsSnapshot | null;
  /** ⇥ was pressed for these words. */
  tabbed: boolean;
  /** Read only when the words ask for it (`isHistoryQuery`). */
  history?: () => readonly HistoryEntry[];
  /** Seconds, for "5 min ago". */
  now: number;
  /** What answers typed asks, and the persona's name, for the Ask row. */
  model?: string | null;
  name?: string;
}

/** The keys a sentence's other ways take when Ask leads: the web's search ❖↩, the files' ⌥↩ (verbs.ts KEYS). */
const WEB_KEY = "❖↩";
const FILES_KEY = "⌥↩";

/** Whether Ask leads (D1132): a sentence of three words or more, a question, or one that found nothing here. */
export function asksFirst(query: string, sections: readonly Section[]): boolean {
  const words = query.trim().split(/\s+/).filter(Boolean).length;
  const found = sections.some((section) => section.id !== "nothing" && section.id !== "files" && section.rows.length > 0);
  return readsLikeSentence(query) && (words >= 3 || query.trim().endsWith("?") || !found);
}

/** Under a leading Ask: "Nothing called …" goes (Dashi answers), the web's first search wears ❖↩ and the files' ⌥↩. */
function underAsk(sections: readonly Section[]): { sections: Section[]; also: AskAlso } {
  const also: AskAlso = {};
  const keyed = sections.map((section): Section => {
    const rows = section.rows.map((row): Row => {
      const action = row.action;
      if (!also.web && row.id.startsWith("fallback:") && action.kind === "run-args") {
        also.web = action;
        return { ...row, shortcut: WEB_KEY };
      }
      if (!also.files && action.kind === "search-files") {
        also.files = action;
        return { ...row, shortcut: FILES_KEY };
      }
      return row;
    });
    if (section.id !== "nothing") return { ...section, rows };
    const { title: _said, ...rest } = section;
    return { ...rest, rows };
  });
  return { sections: keyed, also };
}

/** The Ask section, where it goes: first when Ask leads, else last. */
function placeAsk(out: Section[], row: Row, first: boolean): Section[] {
  const ask: Section = { id: row.id === ASK_ROW ? "ask" : "set-up", rows: [row] };
  return first ? [ask, ...out] : [...out, ask];
}

/** The launcher's sections with agents' added: Now on top of an empty field, history, then Ask, first for a sentence. */
export function withAgents(sections: readonly Section[], input: AgentRowsInput): Section[] {
  const query = input.query.trim();
  const snapshot = input.snapshot;
  if (!snapshot) return [...sections];
  if (!query) {
    if (input.allApps || snapshot.now.length === 0) return [...sections];
    // The agents lead "Open now", over the windows the empty launcher lists there (D1133).
    const agents = snapshot.now.slice(0, NOW_ROWS).map(nowRow);
    const open = sections.find((section) => section.id === "now");
    if (!open) return [{ id: "now", title: "Open now", rows: agents }, ...sections];
    return sections.map((section) => (section === open ? { ...section, rows: [...agents, ...section.rows] } : section));
  }
  let out = [...sections];
  if (isHistoryQuery(query) && input.history) {
    const entries = input.history().slice(0, HISTORY_ROWS);
    const rows = entries.length > 0 ? entries.map((entry) => historyRow(entry, input.now)) : [];
    if (rows.length > 0) out = [...out.filter((section) => section.id !== "nothing"), { id: "history", title: "Agent history", rows }];
  }
  // A sum or a conversion is answered here already ("15% of 80"): Ask only if ⇥ asks for it.
  const answered = sections.some((section) => section.rows.some((row) => row.id === "answer"));
  const sentence = readsLikeSentence(query) && !answered;
  if (!(input.tabbed || sentence) || !(snapshot.answerer || snapshot.unset)) return out;
  const lead = input.tabbed || asksFirst(query, out);
  // With no model, the honest row leads only where nothing here answered; Settings is not where the words were going.
  const first = snapshot.answerer ? lead : input.tabbed || (lead && !out.some((section) => section.id !== "nothing" && section.rows.length > 0));
  const { sections: keyed, also } = first ? underAsk(out) : { sections: out, also: {} };
  const row = snapshot.answerer ? askRow(query, snapshot.answerer, input.model ?? null, input.name, also) : noModelRow(input.name);
  return placeAsk(keyed, row, first);
}

/** "⇥ Ask" at the field's right end, for words that read like a request, when someone answers and Ask is not the row chosen. */
export function askHint(query: string, snapshot: LauncherAgentsSnapshot | null, selected?: string | null): Hint[] {
  return snapshot?.answerer && readsLikeSentence(query) && selected !== ASK_ROW ? [{ keys: "⇥", label: "Ask Dashi" }] : [];
}

/** The placeholder when someone answers: the field takes words to do, not only names. */
export const ASK_PLACEHOLDER = "Search, or ask Dashi";

/** The stop square's press for a row that has one (a Now row, a run), as ResultRow props. */
export function withStop(row: Row, run: (act: AgentAct) => void): { onStop?: () => void } {
  const action = row.action;
  if (!row.stop || action.kind !== "agent") return {};
  const act = action.act;
  if (act.kind !== "now") return {};
  const item = act.item;
  return { onStop: () => run({ kind: "stop", item }) };
}

/** The row selected with nothing held: the first. A sentence's Ask leads and is given (D1132); a trailing Ask never is. */
export function firstChoice(ids: readonly string[]): string | null {
  return ids[0] ?? null;
}

const verb = (id: string, title: string, value: AgentAct, extra: Partial<Verb> = {}): Verb => ({ id, title, effect: act(value), ...extra });

/** An agents' row's verbs, the first being what ↩ does. */
export function agentVerbs(value: AgentAct): Verb[] {
  switch (value.kind) {
    case "now": {
      const { item } = value;
      const stop = verb("stop", item.kind === "task" ? "Stop" : `Stop ${item.name}`, { kind: "stop", item }, { danger: true });
      if (item.kind === "turn") return [verb("go", "Go to window", value, { key: "↩" }), stop];
      if (item.kind === "task") return [{ ...stop, key: "↩" }];
      return [verb("history", "Show in Settings", { kind: "set-up" }, { key: "↩" }), stop];
    }
    case "history": {
      const { entry } = value;
      const undos = entry.steps.flatMap((step, index) =>
        step.undo && !step.undone && step.outcome === "done"
          ? [verb(`undo:${index}`, `Undo: ${step.undo.title}`, { kind: "undo", entry: entry.id, index, undo: step.undo })]
          : [],
      );
      return [verb("show", "Show in Settings", value, { key: "↩" }), ...undos];
    }
    case "ask": {
      // ↩ asks; ❖↩ searches the web and ⌥↩ the files for the same words, when they were offered (D1132).
      const { web, files } = value.also ?? {};
      return [
        verb("do", "Ask", value, { key: "↩" }),
        ...(web ? [{ id: "web", title: web.action.title, key: WEB_KEY, effect: web }] : []),
        ...(files ? [{ id: "files", title: "Search Files", key: FILES_KEY, effect: files }] : []),
      ];
    }
    default:
      return [verb("do", "Set up an agent…", value, { key: "↩" })];
  }
}
