/**
 * Accessibility, before anyone signs in (LK-4, LK-5; decisions.md D985, D1164): a bead of glass at the bottom right,
 * beside power, that opens the switches a person may need to read the screen at all: Text size (a press steps it:
 * Default, Large, Larger, Largest), Increase contrast, Reduce transparency and Reduce motion, the same as Settings ›
 * Accessibility. The rows are a menu's; Esc and a press elsewhere close it. What a change does is the host's: the
 * lock writes the person's settings, the login screen keeps them for itself.
 */

import { Svg, Text, View } from "@mirinjs/metal";
import { type ReactNode, useState } from "react";
import { Frosted } from "../frosted.tsx";
import { ACCESS } from "../glyphs.ts";
import { MENU } from "../menu-place.ts";
import { Switch } from "../switch.tsx";
import { CLEAR, LOCK_SCREEN, type LoginColors, pill, SPACE, scaled, TEXT_SIZES, useTextSize, useType } from "../theme/index.ts";

/** What the bead's rows hold. */
export interface AccessChoices {
  textSize: number;
  increaseContrast: boolean;
  reduceTransparency: boolean;
  reduceMotion: boolean;
}

export type AccessSwitch = Exclude<keyof AccessChoices, "textSize">;

/** The switches, in Settings' order, each with its name. */
export const ACCESS_SWITCHES: readonly { key: AccessSwitch; label: string }[] = [
  { key: "increaseContrast", label: "Increase contrast" },
  { key: "reduceTransparency", label: "Reduce transparency" },
  { key: "reduceMotion", label: "Reduce motion" },
];

/** Text size's words, in TEXT_SIZES' order (Settings' own). */
export const TEXT_SIZE_WORDS = ["Default", "Large", "Larger", "Largest"] as const;

/** The text size after `size`: Default, Large, Larger, Largest, and round again. */
export function nextTextSize(size: number): number {
  const at = (TEXT_SIZES as readonly number[]).indexOf(size);
  return TEXT_SIZES[(at + 1) % TEXT_SIZES.length] ?? TEXT_SIZES[0];
}

/** The menu's width: room for "Reduce transparency" and a switch. */
export const ACCESS_MENU = { width: 248, row: 32 } as const;

const { bead, beadGlyph, beadGap } = LOCK_SCREEN.reach;

export interface AccessBeadProps {
  choices: AccessChoices;
  onChange: (change: Partial<AccessChoices>) => void;
  colors: LoginColors;
  /** The switches that act where it is (the login screen has no motion to reduce); all by default. */
  switches?: readonly AccessSwitch[];
  /** It may show: the rest of the reach arriving fades it in (LK-4). */
  opacity?: number;
}

/** The bead and, open, its menu over it; the host places it (bottom right, before power). */
export function AccessBead({ choices, onChange, colors, switches, opacity = 1 }: AccessBeadProps): ReactNode {
  const [open, setOpen] = useState(false);
  const shown = ACCESS_SWITCHES.filter((row) => switches?.includes(row.key) ?? true);
  const type = useType();
  const words = TEXT_SIZE_WORDS[(TEXT_SIZES as readonly number[]).indexOf(choices.textSize)] ?? TEXT_SIZE_WORDS[0];
  return (
    <View style={{ flexDirection: "column", alignItems: "flex-end", gap: beadGap, opacity }}>
      {open ? (
        <Frosted level="regular" testID="login-access-menu" style={{ width: ACCESS_MENU.width, padding: MENU.padding, borderRadius: MENU.radius }}>
          <AccessRow label="Text size" colors={colors} testID="login-access-text-size" onPress={() => onChange({ textSize: nextTextSize(choices.textSize) })}>
            <Text style={{ fontSize: type.body.size, color: colors.muted }}>{words}</Text>
          </AccessRow>
          {shown.map((row) => (
            <AccessRow
              key={row.key}
              label={row.label}
              colors={colors}
              testID={`login-access-${row.key}`}
              onPress={() => onChange({ [row.key]: !choices[row.key] })}
            >
              <Switch testID={`login-access-${row.key}-switch`} on={choices[row.key]} focusable={false} label={row.label} />
            </AccessRow>
          ))}
        </Frosted>
      ) : null}
      <Frosted
        level="thin"
        testID="login-access"
        focusable
        accessibilityRole="button"
        accessibilityLabel="Accessibility"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={{ width: bead, height: bead, borderRadius: pill(bead), alignItems: "center", justifyContent: "center" }}
      >
        <Svg markup={ACCESS} size={beadGlyph} color={colors.ink} />
      </Frosted>
    </View>
  );
}

/** One row: its name at the left, what it holds at the right; a press anywhere on it acts. */
function AccessRow({
  label,
  colors,
  onPress,
  testID,
  children,
}: {
  label: string;
  colors: LoginColors;
  onPress: () => void;
  testID: string;
  children: ReactNode;
}) {
  const [over, setOver] = useState(false);
  const type = useType();
  const size = useTextSize();
  return (
    <View
      testID={testID}
      focusable
      accessibilityRole="menuitem"
      accessibilityLabel={label}
      onPress={onPress}
      onHoverChange={setOver}
      style={{
        height: scaled(ACCESS_MENU.row, size),
        paddingHorizontal: MENU.inset,
        borderRadius: MENU.rowRadius,
        flexDirection: "row",
        alignItems: "center",
        gap: SPACE.m,
        backgroundColor: over ? colors.button : CLEAR,
      }}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: type.body.size, color: colors.ink }}>{label}</Text>
      </View>
      {children}
    </View>
  );
}
