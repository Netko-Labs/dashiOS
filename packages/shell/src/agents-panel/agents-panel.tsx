/**
 * The agents' panel, under the menu bar's agent mark (agent-mark.tsx;
 * docs/actions.md, "Agents from the launcher"): every agent in one place,
 * a list with keys (decisions.md D1131). Its head says how many run and how
 * many need the person, and ⌥❖A, which opens it from anywhere. A turn that
 * waits on the person comes first, its window named and Done ↩; then the
 * launcher's Ask tasks, then each run from the launcher as its card (its
 * last three steps, the question it waits on, Show, Stop, Undo) and each
 * agent connected from outside as a row (lib/agents-rows.tsx), one for all
 * its sessions; then the runs that ended. Every row has its key, ⌥1 to ⌥9:
 * ↑ ↓ move the keys' lavender ring, ↩ (or a row's ⌥ key) does its way on
 * (Done, Show, Answer), ⌫ stops it, Esc closes. Connections that have
 * called nothing are a quiet line at the foot; "Stop all" stops them all,
 * as ⌃❖Esc does.
 */

import { Frosted, RADIUS, SHADOW, SPACE } from "@dashi/ui";
import { ScrollView, View } from "@mirinjs/metal";
import { useContext, useEffect, useState, useSyncExternalStore } from "react";
import { type AgentInfo, type AgentRuns, idleConnections, isWorking, mergeAgents, type RunView, type TaskView, type Turn } from "../agents/index.ts";
import { ConnectionRow, IdleLine, NoAgents, StopAllFooter } from "./lib/agents-rows.tsx";
import { firstFocus, type PanelRow, panelKey, panelRows, panelSummary, rowKey } from "./lib/panel-list.ts";
import { PanelHead, TurnRow } from "./lib/panel-parts.tsx";
import { actOn, stopRow } from "./lib/row-acts.ts";
import { RunCard } from "./lib/run-card.tsx";
import { panelTaskList, TaskCard, taskWorks } from "./lib/task-cards.tsx";
import { type PanelTasks, PanelTasksContext } from "./tasks.tsx";

export const AGENTS_PANEL = { width: 380, padding: SPACE.s, radius: RADIUS.panelList } as const;

export function useRuns(runs: Pick<AgentRuns, "subscribe" | "getSnapshot">): readonly RunView[] {
  return useSyncExternalStore(runs.subscribe, runs.getSnapshot);
}

export interface PanelActions {
  answer(run: string, question: string, choice: string): void;
  stop(run: string): void;
  show(run: string): void;
  undo(run: string, index: number): void;
  /** Cut a connected agent off (its StoppedNote follows). */
  stopAgent(id: number): void;
  /** Go to the Desktop a connected agent works on (its row's Show). */
  showSpace?(space: number): void;
  /** Every working run and every connected agent, as ⌃❖Esc. */
  stopAll(): void;
  /** Done on a turn, pressed or keyed in the panel: it counts only from the person's own hands. */
  turnDone?(agent: number): void;
  /** The window a turn waits on, brought forward. */
  showTurn?(turn: Turn): void;
  /** The turns waiting on the person, which the panel lists first (a store; the two above act on them). */
  turns?: PanelTurns;
}

/** The turns waiting on the person (agents/ask/now.ts TurnWatch). */
export interface PanelTurns {
  subscribe(listener: () => void): () => void;
  getSnapshot(): readonly Turn[];
}

const NEVER = () => () => {};
const NONE: readonly TaskView[] = [];
const NO_TASKS = (): readonly TaskView[] => NONE;
const NO_TURNS: readonly Turn[] = [];

/** The launcher's Ask tasks (tasks.tsx): what a click on a task's capsule in the bar opens. */
function usePanelTasks(): { source: PanelTasks | null; tasks: TaskView[]; working: TaskView[] } {
  const source = useContext(PanelTasksContext);
  const tasks = panelTaskList(useSyncExternalStore(source?.subscribe ?? NEVER, source ? source.getSnapshot : NO_TASKS));
  return { source, tasks, working: tasks.filter(taskWorks) };
}

/** Stop all: every Ask task still at work, then every run and connection (which also closes the panel). */
function stopAll(actions: PanelActions, tasks: PanelTasks | null, working: readonly string[]): void {
  for (const id of working) tasks?.stop(id);
  actions.stopAll();
}

/** Which row the keys are on (the one the panel opened at, kept in the list as rows come and go), and what a key does. */
function usePanelKeys(rows: readonly PanelRow[], focus: string | null, actions: PanelActions, tasks: PanelTasks | null, onClose: () => void) {
  const [at, setAt] = useState(() => firstFocus(rows, focus));
  // The ring shows once the keys are used, or when the panel opened at a row (KB-2): never just for opening it.
  const [keyed, setKeyed] = useState(focus !== null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new opening moves it, not each change of the rows
  useEffect(() => setAt(firstFocus(rows, focus)), [focus]);
  const lit = Math.min(at, Math.max(0, rows.length - 1));
  const onKey = (event: { key: string; alt: boolean; ctrl: boolean; meta: boolean }) => {
    const key = panelKey(event);
    if (key === null) return;
    if (key.kind === "close") return onClose();
    if (rows.length === 0) return;
    setKeyed(true);
    if (key.kind === "move") return setAt((lit + key.by + rows.length) % rows.length);
    const index = key.kind === "act" && key.index !== null ? key.index : lit;
    const row = rows[index];
    if (!row) return;
    setAt(index);
    if (key.kind === "stop") stopRow(row, actions, tasks);
    else actOn(row, actions, tasks);
  };
  return { at: keyed ? lit : -1, onKey };
}

interface RowProps {
  row: PanelRow;
  index: number;
  focused: boolean;
  now: number;
  actions: PanelActions;
  tasks: PanelTasks | null;
}

/** One row of the list, as its kind draws it, with its key. */
function Row({ row, index, focused, now, actions, tasks }: RowProps) {
  const first = index === 0;
  const keys = rowKey(index);
  switch (row.kind) {
    case "turn":
      return (
        <TurnRow
          turn={row.turn}
          entry={row.entry}
          first={first}
          focused={focused}
          onDone={() => actions.turnDone?.(row.turn.agent)}
          onShow={() => actions.showTurn?.(row.turn)}
        />
      );
    case "task":
      return tasks ? <TaskCard task={row.task} first={first} focused={focused} tasks={tasks} keys={keys} /> : null;
    case "entry":
      return row.entry.run ? (
        <RunCard run={row.entry.run} entry={row.entry} now={now} first={first} focused={focused} actions={actions} keys={keys} />
      ) : (
        <ConnectionRow entry={row.entry} first={first} focused={focused} actions={actions} keys={keys} />
      );
    case "ended":
      return <RunCard run={row.run} now={now} first={first} focused={focused} actions={actions} keys={keys} />;
  }
}

/** The panel under the mark: its head, the list with keys, the idle line, the keys and Stop all. */
export function AgentsPanel({
  runs,
  agents,
  right,
  focus,
  actions,
  onClose,
}: {
  runs: Pick<AgentRuns, "subscribe" | "getSnapshot">;
  /** Who is connected (agents/presence.ts). */
  agents: { subscribe(listener: () => void): () => void; getSnapshot(): readonly AgentInfo[] };
  right: number;
  focus: string | null;
  actions: PanelActions;
  onClose: () => void;
}) {
  const all = useRuns(runs);
  const connected = useSyncExternalStore(agents.subscribe, agents.getSnapshot);
  const turns = actions.turns;
  const waiting = useSyncExternalStore(turns?.subscribe ?? NEVER, turns ? turns.getSnapshot : () => NO_TURNS);
  const now = Date.now();
  const [entries, idle] = [mergeAgents(connected, all), idleConnections(connected, all)];
  const ended = all.filter((run) => !isWorking(run)).sort((a, b) => b.started - a.started);
  const { source, tasks, working } = usePanelTasks();
  const rows = panelRows({ turns: waiting, tasks: source ? tasks : [], entries, ended });
  const { at, onKey } = usePanelKeys(rows, focus, actions, source, onClose);
  return (
    <Frosted
      level="regular"
      testID="agents-panel"
      onWindowKeyDown={onKey}
      style={{
        position: "absolute",
        top: 4,
        // Under the mark's right end; at the screen's right edge when it didn't say (a notification's Show, ⌥❖A).
        ...(right > 0 ? { left: Math.max(8, right - AGENTS_PANEL.width) } : { right: 8 }),
        width: AGENTS_PANEL.width,
        maxHeight: 560,
        flexDirection: "column",
        padding: AGENTS_PANEL.padding,
        borderRadius: AGENTS_PANEL.radius,
        // Regular glass, floored, so a window's words never read through it (DE-4, D781); the compositor draws its rim and hairline.
        shadow: SHADOW.xl,
      }}
    >
      <PanelHead summary={panelSummary(rows)} />
      {rows.length === 0 ? (
        <NoAgents />
      ) : (
        <ScrollView style={{ flexShrink: 1 }}>
          {rows.map((row, index) => (
            <View key={row.id}>
              <Row row={row} index={index} focused={index === at && rows.length > 1} now={now} actions={actions} tasks={source} />
            </View>
          ))}
        </ScrollView>
      )}
      {idle > 0 && <IdleLine idle={idle} rows={rows.length} />}
      {(entries.length > 0 || working.length > 0 || idle > 0 || waiting.length > 0) && (
        <StopAllFooter
          onStopAll={() =>
            stopAll(
              actions,
              source,
              working.map((task) => task.id),
            )
          }
        />
      )}
    </Frosted>
  );
}
