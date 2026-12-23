/** A round button of thin glass on the sign-in's sheet (LK-4): Accessibility, power, the login screen's Back. */

import { Svg } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { Frosted } from "../frosted.tsx";
import { LOCK_SCREEN, type LoginColors, pill } from "../theme/index.ts";

/** A bead's size and its glyph's. */
export interface BeadSize {
  bead: number;
  glyph: number;
}

const LOCK_BEAD: BeadSize = { bead: LOCK_SCREEN.reach.bead, glyph: LOCK_SCREEN.reach.beadGlyph };

export interface GlassBeadProps {
  glyph: string;
  label: string;
  onPress: () => void;
  colors: LoginColors;
  testID: string;
  /** The lock's by default. */
  size?: BeadSize | undefined;
  /** It opens a menu, open now or not. */
  expanded?: boolean;
}

export function GlassBead({ glyph, label, onPress, colors, testID, size = LOCK_BEAD, expanded }: GlassBeadProps): ReactNode {
  return (
    <Frosted
      level="thin"
      testID={testID}
      focusable
      accessibilityRole="button"
      accessibilityLabel={label}
      {...(expanded === undefined ? {} : { accessibilityState: { expanded } })}
      onPress={onPress}
      style={{ width: size.bead, height: size.bead, borderRadius: pill(size.bead), alignItems: "center", justifyContent: "center" }}
    >
      <Svg markup={glyph} size={size.glyph} color={colors.ink} />
    </Frosted>
  );
}
