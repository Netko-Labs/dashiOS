/**
 * What the agents' panel's keys do to a row (decisions.md D1131): ↩ (or the row's ⌥ key) its way on, ⌫ stops it.
 * A turn's way on is Done; a task's is Answer while its plan waits; a run's (at work or ended) is Show, its whole
 * log; a connection's is Show while it works on another Desktop. Stopping is what the row's Stop does.
 */

import type { PanelActions } from "../agents-panel.tsx";
import type { PanelTasks } from "../tasks.tsx";
import type { PanelRow } from "./panel-list.ts";

/** The row's way on, as ↩ or its ⌥ key does it. */
export function actOn(row: PanelRow, actions: PanelActions, tasks: PanelTasks | null): void {
  switch (row.kind) {
    case "turn":
      return actions.turnDone?.(row.turn.agent);
    case "task":
      if (row.task.phase === "planned") tasks?.answer(row.task.id);
      return;
    case "entry": {
      if (row.entry.run) return actions.show(row.entry.run.id);
      const space = row.entry.agent?.space;
      if (space !== undefined) actions.showSpace?.(space);
      return;
    }
    case "ended":
      return actions.show(row.run.id);
  }
}

/** ⌫ on a row: it stops, as its Stop does (a turn: its agent; a connection: every session of it in sight). */
export function stopRow(row: PanelRow, actions: PanelActions, tasks: PanelTasks | null): void {
  switch (row.kind) {
    case "turn":
      return actions.stopAgent(row.turn.agent);
    case "task":
      if (row.task.phase === "asking" || row.task.phase === "planned" || row.task.phase === "running") tasks?.stop(row.task.id);
      return;
    case "entry":
      if (row.entry.run) return actions.stop(row.entry.run.id);
      for (const agent of row.entry.agents ?? (row.entry.agent ? [row.entry.agent] : [])) actions.stopAgent(agent.id);
      return;
    case "ended":
      return;
  }
}
