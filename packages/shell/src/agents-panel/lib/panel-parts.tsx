/**
 * The agents' panel's head, a turn's row and its keys (decisions.md D1131; power-user `mock-agents`): "Agents",
 * how many run and how many need the person, and the key that opens the panel from anywhere; a turn waiting on the
 * person as one row, ringed in attention's pink, its window named, Done ↩ in pink's deep tone under white (CO-14);
 * and the keys every row answers to, at the foot beside Stop all.
 */

import { Button, type ButtonInks, Keycap, ON_AGENT, RADIUS, RISTRETTO, SPACE, TYPE, useColors, useSurface, WEIGHT } from "@dashios/ui";
import { Svg, Text, View } from "@mirinjs/metal";
import { type AgentEntry, discGlyph, type Turn } from "../../agents/index.ts";
import { opaque } from "../../consent.tsx";
import { PANEL_KEY } from "./panel-list.ts";

/** A row's tile: the agent's glyph on the agents' mauve (CO-3), as a run's card has it. */
const TILE = 28;
/** The pink ring of a row that waits on the person (CO-15), and its dot after the name. */
const WAITS = { ring: 1.5, dot: 6 } as const;

/** The head: "Agents", how many run and wait, and ⌥❖A. */
export function PanelHead({ summary }: { summary: string }) {
  const colors = useColors();
  return (
    <View
      testID="agents-head"
      style={{ flexDirection: "row", alignItems: "center", gap: SPACE.s, paddingLeft: SPACE.gap, paddingRight: SPACE.gap, paddingBottom: SPACE.s }}
    >
      <Text style={{ fontSize: TYPE.body.size, fontWeight: WEIGHT.semibold, color: colors.text }}>Agents</Text>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontSize: TYPE.secondary.size, color: colors.textMuted }}>
          {summary}
        </Text>
      </View>
      <Keycap testID="agents-key" keys={PANEL_KEY} />
    </View>
  );
}

/** Done ↩: pink's deep tone under white in both modes, the capsule look as the menu bar's chip draws it. */
function DoneButton({ agent, onDone }: { agent: number; onDone: () => void }) {
  const colors = useColors();
  const inks: ButtonInks = {
    ink: colors.text,
    ground: opaque(colors.launcher),
    edge: colors.separator,
    fill: RISTRETTO.pink.deep.words,
    onFill: colors.onAccent,
    soft: colors.onAccent,
  };
  return <Button testID={`agents-turn-done:${agent}`} look="capsule" size="small" primary label="Done" keys="↩" inks={inks} onPress={onDone} />;
}

export interface TurnRowProps {
  turn: Turn;
  entry: AgentEntry | null;
  first: boolean;
  focused: boolean;
  onDone: () => void;
  /** Its window, brought forward. */
  onShow: () => void;
}

/** A turn: who, what they ask, which window, and Done ↩; ringed pink while it waits, lavender while the keys are on it (KB-2). */
export function TurnRow({ turn, entry, first, focused, onDone, onShow }: TurnRowProps) {
  const colors = useColors();
  const surface = useSurface();
  const name = entry?.name ?? (turn.who.remote ? "Remote agent" : turn.who.name);
  const where = [turn.where ?? null, "paused until you answer"].filter(Boolean).join(" · ");
  return (
    <View
      testID={`agents-turn:${turn.agent}`}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: SPACE.gap,
        padding: SPACE.gap,
        borderRadius: RADIUS.card,
        ...(first ? {} : { marginTop: SPACE.s }),
        backgroundColor: surface.card,
        borderWidth: focused ? SPACE.xxs : WAITS.ring,
        borderColor: focused ? colors.focusRing : colors.attentionMark,
      }}
    >
      <View style={{ width: TILE, height: TILE, borderRadius: RADIUS.control, alignItems: "center", justifyContent: "center", backgroundColor: colors.agent }}>
        <Svg markup={discGlyph(entry?.harness ?? null)} size={15} color={ON_AGENT} />
      </View>
      <View
        testID={`agents-turn-words:${turn.agent}`}
        accessibilityRole="button"
        accessibilityLabel={`Show the window: ${turn.reason}`}
        onPress={onShow}
        style={{ flex: 1, minWidth: 0, flexDirection: "column", gap: SPACE.xxs }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.s }}>
          <View style={{ width: WAITS.dot, height: WAITS.dot, borderRadius: WAITS.dot / 2, backgroundColor: colors.attentionMark }} />
          <Text numberOfLines={1} style={{ fontSize: TYPE.body.size, fontWeight: WEIGHT.semibold, color: colors.text }}>
            {name}
          </Text>
        </View>
        <Text numberOfLines={1} style={{ fontSize: TYPE.secondary.size, color: colors.text }}>
          {`Your turn: ${turn.reason}`}
        </Text>
        <Text numberOfLines={1} style={{ fontSize: TYPE.secondary.size, color: colors.textMuted }}>
          {where}
        </Text>
      </View>
      <DoneButton agent={turn.agent} onDone={onDone} />
    </View>
  );
}

/** One key and what it does, at the foot. */
function KeyWord({ keys, words }: { keys: string; words: string }) {
  const colors = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.xs }}>
      <Keycap keys={keys} />
      <Text style={{ fontSize: TYPE.caption.size, color: colors.textMuted }}>{words}</Text>
    </View>
  );
}

/** The keys every row answers to: ↩ its way on (Done, Show, Answer), ⌫ stop it, ⌃❖Esc every agent from anywhere. */
export function RowKeys() {
  return (
    <View testID="agents-keys" style={{ flexDirection: "row", alignItems: "center", gap: SPACE.m, flexShrink: 1, minWidth: 0 }}>
      <KeyWord keys="↩" words="open" />
      <KeyWord keys="⌫" words="stop" />
      <KeyWord keys="⌃❖Esc" words="all" />
    </View>
  );
}
