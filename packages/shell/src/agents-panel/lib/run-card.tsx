/**
 * A run's card in the agents' panel (../agents-panel.tsx): its harness's tile, what was asked, how it stands, its
 * last three steps, the question it waits on (answered here, not in a sheet over the person's work), Show (the whole
 * log in its own window), Stop, and for an hour after it ends, Undo where its changes can be put back; its key in
 * the panel at its title's end (D1131).
 */

import { CHECK, CLOSE, Keycap, ON_AGENT, OPACITY, RADIUS, SPACE, TYPE, useColors, useSolidTwin, useSurface, WEIGHT } from "@dashios/ui";
import { Svg, Text, View } from "@mirinjs/metal";
import { type AgentEntry, CARD_STEPS, cut, harnessGlyph, isWorking, progressWords, type RunQuestion, type RunView } from "../../agents/index.ts";
import type { PanelActions } from "../agents-panel.tsx";
import { AccessChip, Small, TileDot } from "./agents-rows.tsx";

/** A step's done or failed mark: a glyph on the 16 grid (IC-3). */
const STEP_MARK = 11;
/** A question an agent asks: ringed pink (CO-15), its words and choices on the quiet fill (CO-14). */
const ASK_BOX = { flexDirection: "column", gap: SPACE.xs, marginTop: SPACE.s, padding: SPACE.m, borderWidth: 1.5 } as const;

const minutes = (from: number, to: number): string => {
  const gone = Math.max(0, Math.round((to - from) / 60_000));
  return gone < 1 ? "now" : `${gone} min`;
};

const clock = (at: number): string => new Date(at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

/** The card's second line: "Claude Code · 2 min · step 3 of about 6", or how it ended. */
export function cardLine(run: RunView, now: number): string {
  if (run.ended === null) return [run.harnessName, minutes(run.started, now), progressWords(run)].join(" · ");
  const end = clock(run.ended);
  if (run.phase === "done") return [`Done ${end}`, run.summary ? cut(run.summary.split("\n")[0] ?? "", 60) : ""].filter(Boolean).join(" · ");
  if (run.phase === "stopped") return `Stopped ${end}`;
  return [`Stopped ${end}`, run.error ? cut(run.error, 60) : ""].filter(Boolean).join(" · ");
}

function QuestionBox({ run, question, onAnswer }: { run: RunView; question: RunQuestion; onAnswer: (choice: string) => void }) {
  const colors = useColors();
  return (
    <View
      testID={`agents-question:${run.id}`}
      style={{ ...ASK_BOX, borderRadius: RADIUS.card, backgroundColor: colors.button, borderColor: colors.attentionMark }}
    >
      <Text style={{ fontSize: TYPE.panel.body.size, fontWeight: WEIGHT.semibold, color: colors.text }}>{question.title}</Text>
      {question.detail && <Text style={{ fontSize: TYPE.secondary.size, color: colors.textMuted }}>{question.detail}</Text>}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.s, marginTop: SPACE.xs }}>
        {question.choices.map((choice) => (
          <Small
            key={choice.id}
            testID={`agents-answer:${run.id}:${choice.id}`}
            label={choice.label}
            {...(choice.primary ? { primary: true as const } : {})}
            {...(choice.danger ? { danger: true as const } : {})}
            onPress={() => onAnswer(choice.id)}
          />
        ))}
      </View>
    </View>
  );
}

/** One step of a run at work: a dot while it runs, a tick or a cross once it ends. */
function StepRow({ step }: { step: RunView["steps"][number] }) {
  const colors = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.s, height: 18 }}>
      <View style={{ width: 12, alignItems: "center" }}>
        {step.state === "running" ? (
          <View style={{ width: 7, height: 7, borderRadius: RADIUS.check, backgroundColor: colors.agentInk }} />
        ) : (
          <Svg markup={step.state === "done" ? CHECK : CLOSE} size={STEP_MARK} color={step.state === "done" ? colors.textMuted : colors.error} />
        )}
      </View>
      <Text numberOfLines={1} style={{ fontSize: TYPE.secondary.size, color: step.state === "running" ? colors.text : colors.textMuted }}>
        {step.words}
      </Text>
    </View>
  );
}

interface RunCardProps {
  run: RunView;
  /** Its key in the panel (⌥1–9), at its title's end. */
  keys?: string | null;
  /** It as the mark sees it, while it works: what its connection sees. */
  entry?: AgentEntry;
  now: number;
  first: boolean;
  focused: boolean;
  actions: PanelActions;
}

export function RunCard({ run, entry, now, first, focused, actions, keys = null }: RunCardProps) {
  const colors = useColors();
  const surface = useSurface();
  // The dot's ring: the panel's ground, regular glass's twin.
  const ground = useSolidTwin("regular");
  const working = isWorking(run);
  const steps = run.steps.slice(-CARD_STEPS);
  const undos = run.undos.flatMap((entry, index) => (entry.undone ? [] : [{ index, title: entry.undo.title }]));
  return (
    <View
      testID={`agents-card:${run.id}`}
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
        ...(working ? {} : { opacity: OPACITY.soft }),
      }}
    >
      <View
        style={{
          width: 28,
          height: 28,
          borderRadius: RADIUS.control,
          alignItems: "center",
          justifyContent: "center",
          // An agent's tile (UI-5, CO-3): the agents' mauve under a white glyph (its deep tone by night, CO-14).
          backgroundColor: colors.agent,
          position: "relative",
        }}
      >
        <Svg markup={harnessGlyph(run.harness)} size={15} color={ON_AGENT} />
        {entry?.watching && <TileDot ring={ground} />}
      </View>
      <View style={{ flex: 1, minWidth: 0, flexDirection: "column", gap: SPACE.xxs }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.s, minWidth: 0 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontSize: TYPE.body.size, fontWeight: WEIGHT.semibold, color: colors.text }}>
              {cut(run.request, 60)}
            </Text>
          </View>
          {keys !== null && <Keycap keys={keys} />}
        </View>
        <Text numberOfLines={1} style={{ fontSize: TYPE.secondary.size, color: colors.textMuted }}>
          {cardLine(run, now)}
        </Text>
        {entry?.watching && (
          <View style={{ flexDirection: "row", marginTop: SPACE.xxs }}>
            <AccessChip entry={entry} />
          </View>
        )}
        {working && steps.map((step) => <StepRow key={step.id} step={step} />)}
        {run.question && <QuestionBox run={run} question={run.question} onAnswer={(choice) => actions.answer(run.id, run.question?.id ?? "", choice)} />}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.s, marginTop: SPACE.s }}>
          <Small testID={`agents-show:${run.id}`} label="Show" onPress={() => actions.show(run.id)} />
          {working && <Small testID={`agents-stop:${run.id}`} label="Stop" danger onPress={() => actions.stop(run.id)} />}
          {!working &&
            undos.map((undo) => (
              <Small
                key={undo.index}
                testID={`agents-undo:${run.id}:${undo.index}`}
                label={`Undo: ${undo.title}`}
                onPress={() => actions.undo(run.id, undo.index)}
              />
            ))}
        </View>
      </View>
    </View>
  );
}
