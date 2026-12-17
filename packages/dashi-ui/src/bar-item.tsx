/**
 * A pressable item of the menu bar's one row that is a pill of its own
 * (UI-18): agents working alone (its time left, a press stops it), Dashi's
 * voice while it listens or speaks, the screen recording's stop. A wash in
 * its tone's colour, its mark and words inside (the caller's), 22 tall, a
 * pill; a press acts, the pointer may raise a tip. It is a button, named for
 * screen readers; the bar's keyboard ring reaches it as it does the bar's
 * other items. A colour's pill is its wash (CO-14): by day a 20 % wash of
 * its Light tone under the text, by night its deep tone under white, never a
 * dim wash; the agents' mauve (`agentWash`) or the red of a screen seen or
 * recorded (`captureWash`, D856), each a step deeper under the pointer. On the
 * bar's thin glass (frost-objects board 01, D780) a neutral one is the text
 * at 10 %.
 */

import { type Bounds, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { useOnGlass } from "./frosted.tsx";
import { ACCENT_STEP, deepen, pill, SPACE, useColors, useDark, useTextScale, withAlpha } from "./theme/index.ts";

/** Its measures: the bar's item height, and how far its words sit in. */
export const BAR_ITEM = { height: 22, inset: SPACE.s + SPACE.px } as const;

/** Its washes by day, as parts of their colour: neutral on glass and under the pointer, a capture's and the agents' under the pointer. */
export const BAR_ITEM_WASH = { neutral: 0.1, neutralHover: 0.16, captureHover: 0.28, agentHover: 0.3 } as const;

/** A bar item's job: an agent's (mauve), a capture's (the red that says the screen is taken), or neither. */
export type BarItemTone = "agent" | "capture" | "neutral";

/** The wash a tone sits on, the deeper one under the pointer, and the ink its words take; `glass`: on the bar's glass. */
export function barItemColors(
  tone: BarItemTone,
  colors: ReturnType<typeof useColors>,
  glass = false,
  dark = false,
): { wash: string; hover: string; ink: string } {
  // A colour's wash goes a step deeper under the pointer: by day more of its tone, by night a deeper fill (white only gains).
  const over = (wash: string, tone: string, alpha: number): string => (dark ? deepen(wash, ACCENT_STEP) : withAlpha(tone, alpha));
  switch (tone) {
    case "agent":
      return { wash: colors.agentWash, hover: over(colors.agentWash, colors.agent, BAR_ITEM_WASH.agentHover), ink: colors.onWash };
    case "capture":
      return { wash: colors.captureWash, hover: over(colors.captureWash, colors.error, BAR_ITEM_WASH.captureHover), ink: colors.onWash };
    case "neutral":
      return glass
        ? { wash: withAlpha(colors.text, BAR_ITEM_WASH.neutral), hover: withAlpha(colors.text, BAR_ITEM_WASH.neutralHover), ink: colors.text }
        : { wash: colors.openWash, hover: colors.openWash, ink: colors.text };
  }
}

/** `barItemColors` where the caller is drawn: on glass when a `Frosted` is above it, in the mode in use. */
export function useBarItemColors(tone: BarItemTone): { wash: string; hover: string; ink: string } {
  return barItemColors(tone, useColors(), useOnGlass() !== null, useDark());
}

export interface BarItemProps {
  testID: string;
  /** What it is and what a press does, for screen readers ("Agents work alone, 4:12 left. Stop"). */
  label: string;
  onPress: () => void;
  tone: BarItemTone;
  children: ReactNode;
  onHoverChange?: (hovered: boolean, bounds?: Bounds) => void;
  onLayout?: (bounds: Bounds) => void;
  /** It may shrink and cut its words (the voice's line, in what room the bar leaves it). */
  shrink?: boolean;
  /** Room after the words past the inset (a voice's last bar). */
  endInset?: number;
}

export function BarItem({ testID, label, onPress, tone, children, onHoverChange, onLayout, shrink, endInset = 0 }: BarItemProps) {
  const { wash, hover } = useBarItemColors(tone);
  // Text size grows the bar (D1165): its items with it.
  const height = useTextScale().at(BAR_ITEM.height);
  return (
    <View
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      {...(onHoverChange ? { onHoverChange } : {})}
      {...(onLayout ? { onLayout } : {})}
      style={{
        flexShrink: shrink ? 1 : 0,
        ...(shrink ? { minWidth: 0, overflow: "hidden" as const } : {}),
        flexDirection: "row",
        alignItems: "center",
        gap: SPACE.xs,
        height,
        paddingLeft: BAR_ITEM.inset,
        paddingRight: BAR_ITEM.inset + endInset,
        borderRadius: pill(height),
        backgroundColor: wash,
        hoverBackgroundColor: hover,
      }}
    >
      {children}
    </View>
  );
}
