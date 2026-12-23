/**
 * The login screen's own controls, in its look (LOGIN's washes on the
 * darkened wallpaper): a person's picture, the way back to everyone
 * ("Other users", a drawn chevron: CP-4), the session as a chip, and one
 * person to pick. The greeter puts them round @dashios/ui's LoginScreen; each
 * is a control, so it lives in the kit (H22, UI-1).
 */

import { type FocusChangeInfo, Svg, Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { Frosted } from "./frosted.tsx";
import { CHEVRON_LEFT } from "./glyphs.ts";
import { Picture } from "./picture.tsx";
import { LOGIN, type LoginColors } from "./theme/colors.ts";
import { pill, RADIUS, SPACE, TYPE, WEIGHT } from "./theme/measures.ts";

/**
 * The parts' measures: the picture of the one signing in, and of each person
 * to pick; the chevron; a person's column on the picker, the picker's row
 * kept off the bottom and the room between people; the session chip's height.
 */
export const LOGIN_PARTS = { avatar: 64, pickAvatar: 72, pickWidth: 110, pickerBottom: 140, pickerGap: 32, chevron: 12, chip: 22 } as const;

/** A person's picture in a circle, or their initial: with no picture, or one the host cannot draw. */
export function Avatar({
  name,
  picture,
  size = LOGIN_PARTS.avatar,
  colors = LOGIN,
  glass: glassAsked = false,
}: {
  name: string;
  picture?: string;
  size?: number;
  colors?: LoginColors;
  /** On glass: the initials on regular glass. */
  glass?: boolean;
}): ReactNode {
  const glass = glassAsked;
  const round = { width: size, height: size, borderRadius: pill(size), alignItems: "center", justifyContent: "center" } as const;
  const letter = <Text style={{ fontSize: TYPE.figure.size, fontWeight: WEIGHT.semibold, color: colors.ink }}>{(name[0] ?? "?").toUpperCase()}</Text>;
  const initial = glass ? (
    <Frosted level="regular" style={round}>
      {letter}
    </Frosted>
  ) : (
    <View style={{ ...round, backgroundColor: colors.initialsGround }}>{letter}</View>
  );
  if (!picture) return initial;
  return <Picture source={picture} resizeMode="cover" style={{ width: size, height: size, borderRadius: pill(size) }} fallback={initial} />;
}

/** "‹ Other users": back to choosing who, over the name. */
export function LoginBackLink({
  label,
  onPress,
  testID,
  colors = LOGIN,
}: {
  label: string;
  onPress: () => void;
  testID: string;
  colors?: LoginColors;
}): ReactNode {
  return (
    <View
      testID={testID}
      focusable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ flexDirection: "row", alignItems: "center", gap: SPACE.xxs, marginBottom: SPACE.s, paddingHorizontal: SPACE.s, borderRadius: RADIUS.row }}
    >
      <Svg markup={CHEVRON_LEFT} size={LOGIN_PARTS.chevron} color={colors.muted} />
      <Text style={{ fontSize: TYPE.secondary.size, color: colors.muted }}>{label}</Text>
    </View>
  );
}

/** What a chip is drawn with, in points; `above` keeps it off what is over it. */
export interface ChipSize {
  height: number;
  padding: number;
  above: number;
  fontSize: number;
  lineHeight?: number;
}

const CHIP: ChipSize = { height: LOGIN_PARTS.chip, padding: SPACE.gap, above: SPACE.xs, fontSize: TYPE.secondary.size };

/** The session to start, as a chip that steps to the next on a press. */
export function LoginChip({
  label,
  accessibilityLabel,
  onPress,
  testID,
  colors = LOGIN,
  glass = false,
  size = CHIP,
  onFocusChange,
}: {
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  testID: string;
  colors?: LoginColors;
  /** On glass: thin glass instead of its wash. */
  glass?: boolean;
  /** The login screen's own, by the screen's size (LK-13). */
  size?: ChipSize;
  onFocusChange?: (event: FocusChangeInfo) => void;
}): ReactNode {
  const look = {
    height: size.height,
    marginTop: size.above,
    paddingHorizontal: size.padding,
    justifyContent: "center",
    borderRadius: pill(size.height),
  } as const;
  const { fontSize, lineHeight } = size;
  const words = <Text style={{ fontSize, ...(lineHeight === undefined ? {} : { lineHeight }), color: colors.muted }}>{label}</Text>;
  const role = { testID, focusable: true, accessibilityRole: "button", accessibilityLabel, onPress, ...(onFocusChange ? { onFocusChange } : {}) } as const;
  // On glass (the login screen's sheet) the chip is thin glass; elsewhere its wash.
  return glass ? (
    <Frosted level="thin" {...role} style={look}>
      {words}
    </Frosted>
  ) : (
    <View {...role} style={{ ...look, backgroundColor: colors.chip }}>
      {words}
    </View>
  );
}

/** One person on the picker: their picture over their name. */
export function LoginPerson({
  name,
  picture,
  onPress,
  testID,
  colors = LOGIN,
  glass: glassAsked = false,
}: {
  name: string;
  picture?: string;
  onPress: () => void;
  testID: string;
  colors?: LoginColors;
  glass?: boolean;
}): ReactNode {
  const glass = glassAsked;
  return (
    <View
      testID={testID}
      focusable
      accessibilityRole="button"
      accessibilityLabel={name}
      onPress={onPress}
      style={{
        flexDirection: "column",
        alignItems: "center",
        gap: SPACE.gap,
        width: LOGIN_PARTS.pickWidth,
        paddingVertical: SPACE.s,
        borderRadius: RADIUS.sheet,
      }}
    >
      <Avatar name={name} picture={picture} size={LOGIN_PARTS.pickAvatar} colors={colors} glass={glass} />
      <Text style={{ fontSize: TYPE.body.size, fontWeight: WEIGHT.semibold, color: colors.ink }}>{name}</Text>
    </View>
  );
}
