/**
 * The agents' panel as a list with keys (decisions.md D1131; the roast's power-user `mock-agents`): every row in the
 * order it is drawn and keyed, what the head says of them, and what a key does. A turn waiting on the person comes
 * first, as one row with its agent; then the launcher's Ask tasks, the agents at work, waiting, connected, and the
 * runs that ended. The first nine rows have ⌥1 to ⌥9. Pure.
 */

import type { AgentEntry, RunView, TaskView, Turn } from "../../agents/index.ts";

export type PanelRow =
  /** An agent handed the person a window: Done ↩; its connection's row folds into this one. */
  | { kind: "turn"; id: string; turn: Turn; entry: AgentEntry | null }
  | { kind: "task"; id: string; task: TaskView }
  | { kind: "entry"; id: string; entry: AgentEntry }
  | { kind: "ended"; id: string; run: RunView };

export interface PanelRowsInput {
  turns: readonly Turn[];
  tasks: readonly TaskView[];
  entries: readonly AgentEntry[];
  ended: readonly RunView[];
}

/** The entry an agent's turn belongs to: the connection whose session handed the window over. */
function entryOf(turn: Turn, entries: readonly AgentEntry[]): AgentEntry | null {
  return entries.find((entry) => entry.kind === "connection" && (entry.agents ?? []).some((agent) => agent.id === turn.agent)) ?? null;
}

/** Every row, top to bottom: turns, tasks, the agents (a turn's own left out), the runs that ended. */
export function panelRows({ turns, tasks, entries, ended }: PanelRowsInput): PanelRow[] {
  const folded = new Set<string>();
  const waiting: PanelRow[] = turns.map((turn) => {
    const entry = entryOf(turn, entries);
    if (entry) folded.add(entry.key);
    return { kind: "turn", id: `turn:${turn.agent}`, turn, entry };
  });
  return [
    ...waiting,
    ...tasks.map((task): PanelRow => ({ kind: "task", id: `task:${task.id}`, task })),
    ...entries.filter((entry) => !folded.has(entry.key)).map((entry): PanelRow => ({ kind: "entry", id: entry.key, entry })),
    ...ended.map((run): PanelRow => ({ kind: "ended", id: `ended:${run.id}`, run })),
  ];
}

const taskWorking = (task: TaskView): boolean => task.phase === "asking" || task.phase === "running";

/** What the head says of the rows: "3 running · 1 needs you", "1 running", "2 need you", or "None running". */
export function panelSummary(rows: readonly PanelRow[]): string {
  const needs = rows.filter(
    (row) => row.kind === "turn" || (row.kind === "entry" && row.entry.phase === "waiting") || (row.kind === "task" && row.task.phase === "planned"),
  ).length;
  const running = rows.filter((row) => (row.kind === "entry" && row.entry.phase === "working") || (row.kind === "task" && taskWorking(row.task))).length;
  const parts = [running > 0 ? `${running} running` : null, needs > 0 ? `${needs} ${needs === 1 ? "needs" : "need"} you` : null].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : "None running";
}

/** The key at a row's end: ⌥1 to ⌥9 for the first nine rows, none after. */
export const rowKey = (index: number): string | null => (index < 9 ? `⌥${index + 1}` : null);

/** The key that opens and closes the panel from anywhere (keymap.ts, `dashi://dashi/agents`). */
export const PANEL_KEY = "⌥❖A";

export type PanelKey =
  | { kind: "move"; by: 1 | -1 }
  /** The row's way on (Done, Show, Answer): the row the keys are on, or row `index` (⌥1–9). */
  | { kind: "act"; index: number | null }
  | { kind: "stop" }
  | { kind: "close" };

/** What a key does in the panel: ↑ ↓ move, ↩ the row's way on, ⌥1–⌥9 a row's, ⌫ stops it, Esc closes. */
export function panelKey(key: { key: string; alt: boolean; ctrl: boolean; meta: boolean }): PanelKey | null {
  if (key.ctrl || key.meta) return null;
  if (key.alt) return /^[1-9]$/.test(key.key) ? { kind: "act", index: Number(key.key) - 1 } : null;
  switch (key.key) {
    case "escape":
      return { kind: "close" };
    case "up":
      return { kind: "move", by: -1 };
    case "down":
      return { kind: "move", by: 1 };
    case "enter":
      return { kind: "act", index: null };
    case "backspace":
    case "delete":
      return { kind: "stop" };
    default:
      return null;
  }
}

/** Where the keys start: the row the panel was opened at (a run's, a task's), else the first. */
export function firstFocus(rows: readonly PanelRow[], focus: string | null): number {
  if (focus === null) return 0;
  const at = rows.findIndex(
    (row) => (row.kind === "entry" && row.entry.run?.id === focus) || (row.kind === "ended" && row.run.id === focus) || row.id === focus,
  );
  return Math.max(0, at);
}
