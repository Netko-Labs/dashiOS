/**
 * Who signs in (LK-1, LK-4; decisions.md D983): the person's face, their picture or their initials (Inter
 * Display SemiBold, `INITIALS` of the face's size: 15 on the lock's 40) on a bead of glass, a thin level that
 * the lock wears as its own (milk 0.62 by day, black 0.34 by night: `GLASS.locked.thin`), its wash where
 * no glass is drawn; the name under it. The face grows as the person reaches (40 → 64), so its size is the
 * host's.
 */

import { Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { Frosted } from "../frosted.tsx";
import { Picture } from "../picture.tsx";
import { type LoginColors, pill, useType, WEIGHT } from "../theme/index.ts";

/** The initials' size, a share of the face's (15 on 40, LK-1's table). */
export const INITIALS = 0.375;

/** A person's initials: the first letters of their first two words ("Alex Kim" → "AK"). */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return (
    words
      .slice(0, 2)
      .map((word) => (word[0] ?? "").toLocaleUpperCase())
      .join("") || "?"
  );
}

export interface FaceBeadProps {
  name: string;
  /** Their account picture (an absolute path); the initials without one, or when the host cannot draw it. */
  picture?: string | undefined;
  /** The face's size in points. */
  size: number;
  colors: LoginColors;
  /** The host draws Inter Display (`displayFont`). */
  display: boolean;
  /** A colour of their own behind the initials (`faceGround`, the login screen's) in place of glass. */
  ground?: string;
  testID?: string;
}

export function FaceBead({ name, picture, size, colors, display, ground, testID = "lock-face" }: FaceBeadProps): ReactNode {
  const round = { width: size, height: size, borderRadius: pill(size), alignItems: "center", justifyContent: "center" } as const;
  const letters = (
    <Text style={{ fontSize: size * INITIALS, fontWeight: WEIGHT.semibold, color: colors.ink, ...(display ? { fontFamily: "display" } : {}) }}>
      {initialsOf(name)}
    </Text>
  );
  const initials = ground ? (
    <View testID={testID} style={{ ...round, backgroundColor: ground }}>
      {letters}
    </View>
  ) : (
    <Frosted level="thin" testID={testID} style={round}>
      {letters}
    </Frosted>
  );
  if (!picture) return initials;
  return (
    <View testID={testID} style={round}>
      <Picture source={picture} resizeMode="cover" style={{ width: size, height: size, borderRadius: pill(size) }} fallback={initials} />
    </View>
  );
}

/** The name under the face (Inter SemiBold 15). */
export function FaceName({ name, colors }: { name: string; colors: LoginColors }): ReactNode {
  const type = useType();
  return (
    <Text
      numberOfLines={1}
      style={{ fontSize: type.heading.size, lineHeight: type.heading.line, fontWeight: WEIGHT.semibold, color: colors.ink, textAlign: "center" }}
    >
      {name}
    </Text>
  );
}
