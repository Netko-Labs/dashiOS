/**
 * A round button on the sign-in's sheet (LK-4): Accessibility, power, the login screen's Back. Thin glass on the lock;
 * on the login screen a wash of white, as its field and its chip are (LK-13): the lock's glass is black by night, and
 * the sheet there always is.
 */

import { Svg, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { Frosted } from "../frosted.tsx";
import { MENU } from "../menu-place.ts";
import { LOCK_SCREEN, type LoginColors, pill } from "../theme/index.ts";
import { useRingReport } from "./lib/ring.ts";

/** A bead's size and its glyph's. */
export interface BeadSize {
  bead: number;
  glyph: number;
  /** Its fill in place of glass. */
  ground?: string;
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
  const ring = useRingReport(testID);
  const role = {
    ...ring,
    testID,
    focusable: true,
    accessibilityRole: "button",
    accessibilityLabel: label,
    ...(expanded === undefined ? {} : { accessibilityState: { expanded } }),
    onPress,
  } as const;
  const style = { width: size.bead, height: size.bead, borderRadius: pill(size.bead), alignItems: "center", justifyContent: "center" } as const;
  const drawn = <Svg markup={glyph} size={size.glyph} color={colors.ink} />;
  return size.ground === undefined ? (
    <Frosted level="thin" {...role} style={style}>
      {drawn}
    </Frosted>
  ) : (
    <View {...role} style={{ ...style, backgroundColor: size.ground }}>
      {drawn}
    </View>
  );
}

/** Who opens a bead's menu when it isn't the bead itself: a host with several keeps one open at a time (LK-13). */
export interface BeadMenu {
  isOpen: boolean;
  onToggle: () => void;
}

export interface MenuBeadProps extends Omit<GlassBeadProps, "onPress" | "expanded"> {
  menu: BeadMenu;
  /** The menu floats over the bead, so the beads beside it stay where they are; else it stands in the row. */
  floats: boolean;
  menuID: string;
  width: number;
  opacity: number;
  children: ReactNode;
}

/** A bead and, open, its menu over it. */
export function MenuBead({ menu, floats, menuID, width, opacity, children, ...bead }: MenuBeadProps): ReactNode {
  const { bead: side } = bead.size ?? LOCK_BEAD;
  const gap = LOCK_SCREEN.reach.beadGap;
  const rows = menu.isOpen ? (
    <Frosted level="regular" testID={menuID} style={{ width, padding: MENU.padding, borderRadius: MENU.radius }}>
      {children}
    </Frosted>
  ) : null;
  return (
    <View style={{ flexDirection: "column", alignItems: "flex-end", gap, opacity }}>
      {rows && floats ? <View style={{ position: "absolute", right: 0, bottom: side + gap }}>{rows}</View> : rows}
      <GlassBead {...bead} expanded={menu.isOpen} onPress={menu.onToggle} />
    </View>
  );
}
