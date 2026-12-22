/**
 * "Your turn" in the menu bar (decisions.md D1130; the roast's delight
 * `mock-turn` and power-user `mock-agents`): an agent handed a window to the
 * person (hand_over) and waits until Done. A chip in the bar's one row,
 * against the agents' mark, instead of a banner over the window it waits on,
 * which wears a ring of attention's pink until Done (agent-sheets/lib/turns.ts).
 * On the card's ground, ringed in attention's pink (CO-15): the paused glyph
 * in pink's ink, "Your turn" SemiBold, what the agent asks in the sub, cut
 * at a word's end, then Done, pink's deep tone under white in both modes
 * (CO-14). A press on the words brings the window forward; Done counts only
 * when the person's own hands press it. It never goes into "…" (MB-2), and it
 * never pushes the bar's items there either (D1221): where the bar has no
 * room for it as built, it says less, first the paused glyph, "Your turn" and
 * Done, then the paused glyph and Done alone.
 */

import { BAR_ITEM, Button, type ButtonInks, pill, RISTRETTO, SPACE, TYPE, useColors, WEIGHT } from "@dashios/ui";
import { Svg, Text, View } from "@mirinjs/metal";
import type { Turn } from "../../agents/index.ts";
import { opaque } from "../../consent.tsx";
import { PAUSED } from "../../glyphs.ts";

/** The chip's measures: the bar item's height, its pink ring, the paused glyph, and at most this much of what is asked. */
export const TURN_CHIP = { height: BAR_ITEM.height, ring: 1.5, glyph: 10, asked: 220, inset: SPACE.s } as const;

/** What the chip says of a turn, for a screen reader and the bar's keyboard ring. */
export const turnLabel = (turn: Pick<Turn, "reason">): string => `Your turn: ${turn.reason}. Done`;

/**
 * Its forms, widest first (D1221): as built (what is asked too), short ("Your turn" and Done: no task words, no
 * window's name), and the paused glyph and Done alone. The bar wears the widest its room takes (menubar-fit.ts).
 */
export type TurnForm = "full" | "short" | "done";
/** The forms the bar may narrow it to, in order. */
export const NARROWER_TURN_FORMS: readonly TurnForm[] = ["short", "done"];

export interface TurnChipProps {
  turn: Turn;
  /** How much it says (D1221); as built by default. */
  form?: TurnForm;
  /** Done: the agent goes on (it counts only if the person's own hands pressed it). */
  onDone: () => void;
  /** The words: the window it waits on, brought forward. */
  onShow: () => void;
}

export function TurnChip({ turn, form = "full", onDone, onShow }: TurnChipProps) {
  const colors = useColors();
  // Done is pink's deep tone under white, by day and by night (CO-14): the capsule look, in attention's colours.
  const done: ButtonInks = {
    ink: colors.text,
    ground: opaque(colors.launcher),
    edge: colors.separator,
    fill: RISTRETTO.pink.deep.words,
    onFill: colors.onAccent,
    soft: colors.textMuted,
  };
  return (
    <View
      testID="turn-chip"
      style={{
        flexShrink: 0,
        flexDirection: "row",
        alignItems: "center",
        gap: SPACE.s,
        height: TURN_CHIP.height,
        paddingLeft: TURN_CHIP.inset,
        borderRadius: pill(TURN_CHIP.height),
        borderWidth: TURN_CHIP.ring,
        borderColor: colors.attentionMark,
        backgroundColor: opaque(colors.launcher),
      }}
    >
      <View
        testID="turn-chip-words"
        accessibilityRole="button"
        accessibilityLabel={`Show the window: ${turn.reason}`}
        onPress={onShow}
        style={{ flexDirection: "row", alignItems: "center", gap: SPACE.xs, minWidth: 0 }}
      >
        <Svg markup={PAUSED} size={TURN_CHIP.glyph} color={colors.attention} />
        {form !== "done" && (
          <Text numberOfLines={1} style={{ fontSize: TYPE.panel.detail.size, fontWeight: WEIGHT.semibold, color: colors.text }}>
            Your turn
          </Text>
        )}
        {form === "full" && (
          <View style={{ maxWidth: TURN_CHIP.asked, flexShrink: 1 }}>
            <Text numberOfLines={1} style={{ fontSize: TYPE.panel.detail.size, color: colors.textMuted }}>
              {turn.reason}
            </Text>
          </View>
        )}
      </View>
      <Button testID="turn-chip-done" look="capsule" size="small" primary label="Done" inks={done} onPress={onDone} />
    </View>
  );
}
