/**
 * "Your turn": an agent handed a window to the person (hand_over). One pill
 * at the top centre of the screen, over the windows (no second bar), as the
 * glass boards drew it (frost-objects 18: 560 × 96, radius 48): what the
 * agent asks, 15 SemiBold, what happens next in the sub, and Done, the
 * primary. The agent is paused and its pictures blank that window until Done
 * is pressed by the person. Regular glass; an agent that waits on the person
 * asks, so the pill is ringed in attention's pink and its dot is pink (CO-15,
 * D1007), never the agents' mauve, which says an agent acts. While it shows,
 * the banners' lane starts under it (NO-6).
 */

import { Button, Frosted, pill, SHADOW, SHADOW_REACH, SPACE, TYPE, useColors, WEIGHT } from "@dashi/ui";
import { Text, View } from "@mirinjs/metal";
import type { Turn } from "../../agents/index.ts";

/** The pill as drawn: 560 × 96, ringed 2, its dot 10, hung `top` under the surface's top. */
const PILL = { width: 560, height: 96, top: SPACE.sheet } as const;
/** The surface (the pill and its xl shadow's whole reach, so no edge cuts it), and the pill. */
export const TURN = {
  width: PILL.width + 2 * SHADOW_REACH.xl.side,
  height: PILL.top + PILL.height + SHADOW_REACH.xl.below,
  pill: PILL,
  ring: 2,
  dot: 10,
  gap: SPACE.button,
  inset: 30,
} as const;

/** How far below the surface's top the pill's foot is: the banners' lane starts under it (NO-6). */
export const TURN_FOOT = PILL.top + PILL.height;

/** The pill's rect in its surface: where it takes the pointer (the IPC's `input-region`; D1012). */
export const TURN_HIT = { x: (TURN.width - PILL.width) / 2, y: PILL.top, width: PILL.width, height: PILL.height } as const;

export function TurnBanner({ turn, onDone }: { turn: Turn; onDone: () => void }) {
  const colors = useColors();
  const subject = turn.who.remote ? "The agent" : turn.who.name;
  return (
    <View style={{ flex: 1, alignItems: "center", paddingTop: TURN.pill.top }}>
      <Frosted
        level="regular"
        occlude
        testID="turn-pill"
        style={{
          width: TURN.pill.width,
          height: TURN.pill.height,
          flexDirection: "row",
          alignItems: "center",
          gap: TURN.gap,
          paddingLeft: TURN.inset,
          paddingRight: SPACE.sheet,
          borderRadius: pill(TURN.pill.height),
          borderWidth: TURN.ring,
          borderColor: colors.attentionMark,
          shadow: SHADOW.xl,
        }}
      >
        <View testID="turn-dot" style={{ width: TURN.dot, height: TURN.dot, borderRadius: pill(TURN.dot), backgroundColor: colors.attentionMark }} />
        <View style={{ flex: 1, flexDirection: "column", gap: SPACE.xxs, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ fontSize: TYPE.heading.size, lineHeight: TYPE.heading.line, fontWeight: WEIGHT.semibold, color: colors.text }}>
            {`Your turn: ${turn.reason}`}
          </Text>
          <Text style={{ fontSize: TYPE.panel.body.size, lineHeight: TYPE.panel.body.line, color: colors.textMuted }}>
            {`${subject} is paused and can’t see this window until Done.`}
          </Text>
        </View>
        <Button testID="turn-done" label="Done" primary onPress={onDone} />
      </Frosted>
    </View>
  );
}
