/**
 * An Ask task's card in the agents' panel (../agents-panel.tsx): what was
 * asked, who answers and how it stands, its steps as Dashi words them, what
 * it said when it is done, Stop while it can be stopped, and Undo for each
 * settings change that can be put back. A plan that waits for a yes is not
 * answered here: "Answer" shows it where it is (the card on the Dock, or
 * the launcher). Its key in the panel (⌥1–9) at its title's end (D1131).
 */

import { CHECK, CLOSE, Keycap, ON_COLOUR, OPACITY, RADIUS, SPACE, TYPE, toneOf, useColors, useDark, useSurface, WEIGHT } from "@dashios/ui";
import { Svg, Text, View } from "@mirinjs/metal";
import { cut, type TaskView } from "../../agents/index.ts";
import { SPARK } from "../../shared/settings/index.ts";
import type { PanelTasks } from "../tasks.tsx";
import { Small } from "./agents-rows.tsx";

/** The panel's focus for a task's card (the bar's `taskFocus`). */
export const taskCardFocus = (id: string): string => `task:${id}`;

/** Tasks the panel shows: at work or waiting first, then the ones that ended, newest first, a few. */
export const ENDED_TASKS = 4;
export const taskWorks = (task: TaskView): boolean => task.phase === "asking" || task.phase === "planned" || task.phase === "running";
export function panelTaskList(tasks: readonly TaskView[]): TaskView[] {
  const ended = tasks.filter((task) => task.phase === "done" || (task.phase === "failed" && task.leftNow !== true)).slice(0, ENDED_TASKS);
  return [...tasks.filter(taskWorks), ...ended];
}

/** The card's second line: who answers, and how it stands. */
export function taskLine(task: TaskView): string {
  const how =
    task.phase === "asking"
      ? "Thinking"
      : task.phase === "planned"
        ? "Waiting for you"
        : task.phase === "running"
          ? `Step ${Math.min(task.steps.length, task.steps.filter((step) => step.state.kind !== "ready").length)} of ${task.steps.length}`
          : task.phase === "done"
            ? "Done"
            : task.phase === "failed"
              ? (task.failure?.text ?? "Didn’t answer")
              : "Stopped";
  return `${task.answerer.name} · ${how}`;
}

/** A step's mark: a glyph on the 16 grid (IC-3), the dash a skipped step's. */
const STEP_MARK = 11;
const SKIPPED = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M4.5 8h7" stroke="#000" stroke-width="1.6" stroke-linecap="round"/></svg>`;

function TaskStep({ step }: { step: TaskView["steps"][number] }) {
  const colors = useColors();
  const kind = step.state.kind;
  const mark = kind === "done" ? CHECK : kind === "failed" || kind === "invalid" || kind === "not-allowed" ? CLOSE : kind === "skipped" ? SKIPPED : "";
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.s, height: 18 }}>
      <View style={{ width: 12, alignItems: "center" }}>
        {mark === "" ? (
          <View style={{ width: 7, height: 7, borderRadius: RADIUS.check, backgroundColor: kind === "running" ? colors.agentInk : colors.separator }} />
        ) : (
          <Svg markup={mark} size={STEP_MARK} color={kind === "done" || kind === "skipped" ? colors.textMuted : colors.error} />
        )}
      </View>
      <Text numberOfLines={1} style={{ fontSize: TYPE.secondary.size, color: kind === "running" || kind === "ready" ? colors.text : colors.textMuted }}>
        {step.undone ? `${step.title} (put back)` : step.title}
      </Text>
    </View>
  );
}

export function TaskCard({
  task,
  first,
  focused,
  tasks,
  keys = null,
}: {
  task: TaskView;
  first: boolean;
  focused: boolean;
  tasks: PanelTasks;
  keys?: string | null;
}) {
  const colors = useColors();
  const surface = useSurface();
  // An agent's tile (UI-5, CO-3): the agents' mauve under a white glyph, its deep glyph tone by night (CO-14).
  const tile = toneOf("mauve", useDark()).tile;
  const works = taskWorks(task);
  const undos = task.steps.flatMap((step, index) => (step.undo && !step.undone ? [{ index, undo: step.undo }] : []));
  return (
    <View
      testID={`agents-task:${task.id}`}
      style={{
        flexDirection: "row",
        gap: SPACE.gap,
        padding: SPACE.gap,
        borderRadius: RADIUS.card,
        // A card is a fill on the panel's glass (frost-objects board 03), a step apart from the one above; the one
        // the panel's keys are on wears the keyboard's lavender ring (KB-2), its ground and words unchanged (D880).
        ...(first ? {} : { marginTop: SPACE.s }),
        backgroundColor: surface.card,
        ...(focused ? { borderWidth: SPACE.xxs, borderColor: colors.focusRing } : {}),
        ...(works ? {} : { opacity: OPACITY.soft }),
      }}
    >
      <View style={{ width: 28, height: 28, borderRadius: RADIUS.control, alignItems: "center", justifyContent: "center", backgroundColor: tile }}>
        <Svg markup={SPARK} size={15} color={ON_COLOUR} />
      </View>
      <View style={{ flex: 1, minWidth: 0, flexDirection: "column", gap: SPACE.xxs }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.s, minWidth: 0 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontSize: TYPE.body.size, fontWeight: WEIGHT.semibold, color: colors.text }}>
              {cut(task.request, 60)}
            </Text>
          </View>
          {keys !== null && <Keycap keys={keys} />}
        </View>
        <Text numberOfLines={1} style={{ fontSize: TYPE.secondary.size, color: task.phase === "planned" ? colors.attention : colors.textMuted }}>
          {taskLine(task)}
        </Text>
        {task.steps.map((step) => (
          <TaskStep key={step.id} step={step} />
        ))}
        {task.said !== "" && !works && (
          <View testID={`agents-task-said:${task.id}`} style={{ marginTop: SPACE.xxs }}>
            <Text style={{ fontSize: TYPE.panel.body.size, color: colors.text }}>{task.said}</Text>
          </View>
        )}
        {(works || undos.length > 0) && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.s, marginTop: SPACE.s }}>
            {task.phase === "planned" && <Small testID={`agents-task-answer:${task.id}`} label="Answer" primary onPress={() => tasks.answer(task.id)} />}
            {works && <Small testID={`agents-task-stop:${task.id}`} label="Stop" danger onPress={() => tasks.stop(task.id)} />}
            {!works &&
              undos.map(({ index, undo }) => (
                <Small
                  key={index}
                  testID={`agents-task-undo:${task.id}:${index}`}
                  label={`Undo: ${undo.title}`}
                  onPress={() => tasks.undo(task.id, index, undo)}
                />
              ))}
          </View>
        )}
      </View>
    </View>
  );
}
