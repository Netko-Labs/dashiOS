/**
 * The lock's cards as controls (LK-6, LK-9; decisions.md D989, D990): a press asks for the password, then opens
 * the card's app, so each is a button. A card along the foot is `card` big, `cardRadius` round, on paper glass
 * (the lock wears its own paper: the wallpaper frosted σ 20 under milk or black, floored for its words); the
 * live card is `live` big, `radius` round, on regular glass (the lock's: the sheet's), ringed in attention's
 * pink when an agent needs you; its buttons are `button` discs of the field's wash. What is inside is the host's.
 */

import { Svg, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { Frosted } from "../frosted.tsx";
import { LOCK_SCREEN, type LoginColors, pill, SPACE } from "../theme/index.ts";

const { rest, live } = LOCK_SCREEN;

/** The ring round a live card that needs the person: 2 points of attention's pink. */
export const LIVE_RING = 2;

export interface LockCardFrameProps {
  /** The card as one sentence, for a screen reader. */
  label: string;
  onPress: () => void;
  testID: string;
  children: ReactNode;
}

/** A card along the foot. */
export function LockCardFrame({ label, onPress, testID, children }: LockCardFrameProps): ReactNode {
  return (
    <Frosted
      level="paper"
      testID={testID}
      focusable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        width: rest.card.width,
        height: rest.card.height,
        borderRadius: rest.cardRadius,
        paddingHorizontal: rest.cardPadding,
        paddingVertical: rest.cardPaddingY,
        flexDirection: "column",
      }}
    >
      {children}
    </Frosted>
  );
}

export interface LiveCardFrameProps extends LockCardFrameProps {
  /** Ringed in this colour (attention's pink: an agent needs you), or not. */
  ring?: string | null;
  /** Announced at once (a call, an agent that needs you), or politely. */
  urgent?: boolean;
}

/** The one live card: a row, its tile, its words and its buttons. */
export function LiveCardFrame({ label, onPress, testID, children, ring = null, urgent = false }: LiveCardFrameProps): ReactNode {
  return (
    <Frosted
      level="regular"
      testID={testID}
      focusable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityLiveRegion={urgent ? "assertive" : "polite"}
      onPress={onPress}
      style={{
        width: live.width,
        height: live.height,
        borderRadius: live.radius,
        paddingHorizontal: live.padding,
        flexDirection: "row",
        alignItems: "center",
        gap: SPACE.gap,
        ...(ring ? { borderWidth: LIVE_RING, borderColor: ring } : {}),
      }}
    >
      {children}
    </Frosted>
  );
}

export interface GlassRoundButtonProps {
  glyph: string;
  /** What it does ("Pause", "Next"). */
  label: string;
  onPress: () => void;
  colors: LoginColors;
  testID: string;
}

/** A live card's button: a disc of the field's wash, its glyph in the words' colour; it works without signing in. */
export function GlassRoundButton({ glyph, label, onPress, colors, testID }: GlassRoundButtonProps): ReactNode {
  return (
    <View
      testID={testID}
      focusable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        width: live.button,
        height: live.button,
        borderRadius: pill(live.button),
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.field,
      }}
    >
      <Svg markup={glyph} size={live.glyph} color={colors.ink} />
    </View>
  );
}
