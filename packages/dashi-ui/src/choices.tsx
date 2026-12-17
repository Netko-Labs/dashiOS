/** Choices: options as pills in a row that wraps (controls.tsx has the grouped rows they sit in). */

import { Text, View } from "@mirinjs/metal";
import { buttonLook } from "./button-look.ts";
import { useControlState } from "./control-state.tsx";
import { pill, SPACE, TYPE, useColors } from "./theme/index.ts";

export interface Choice<T> {
  value: T;
  /** Its words, or its name when it shows a glyph (screen readers and agents say it). */
  label: string;
  /** A glyph in place of the words (a segmented control's view switch). */
  glyph?: string;
  /** The key that picks it ("❖1"), worn over its segment while ❖ is held (UI-20). */
  keys?: string;
}

/** Choices as pills in a row that wraps; the chosen one takes the accent. */
export function Choices<T extends string | number>({
  options,
  value,
  onChange,
  testID,
  disabled,
  focused,
}: {
  options: ReadonlyArray<Choice<T>>;
  value: T;
  onChange: (value: T) => void;
  testID: string;
  disabled?: boolean;
  /** Keyboard focus is in the row (`data-focused`, the gallery's state rows); real keyboard focus is Metal's ring (KB-2). */
  focused?: boolean;
}) {
  const state = useControlState({ disabled, focused });
  return (
    // One Tab stop; the arrows move between the pills, Space or Return picks one (KB-1).
    <View
      testID={testID}
      focusGroup
      accessibilityRole="group"
      data-focused={state.focused}
      style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.s, opacity: state.opacity }}
    >
      {options.map((option) => (
        <Pill
          key={String(option.value)}
          label={option.label}
          chosen={option.value === value}
          testID={`${testID}:${option.value}`}
          onPress={disabled ? undefined : () => onChange(option.value)}
        />
      ))}
    </View>
  );
}

/** A choice pill's height (UI-2); its ends are round. */
const PILL_HEIGHT = 26;

/** One choice pill: kombu when chosen, the quiet fill otherwise; deeper while held. */
function Pill({ label, chosen, testID, onPress }: { label: string; chosen: boolean; testID: string; onPress?: () => void }) {
  const colors = useColors();
  const state = useControlState({ disabled: onPress === undefined });
  const look = buttonLook(colors, chosen ? "chosen" : "secondary", { pressed: state.pressed });
  return (
    <View
      testID={testID}
      focusable={onPress !== undefined}
      accessibilityRole="button"
      accessibilityState={{ selected: chosen }}
      onPress={onPress}
      onPointer={state.onPointer}
      style={{
        height: PILL_HEIGHT,
        paddingHorizontal: SPACE.inset,
        borderRadius: pill(PILL_HEIGHT),
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: look.fill,
        hoverBackgroundColor: onPress ? look.hover : look.fill,
        focusRingColor: colors.focusRing,
      }}
    >
      <Text style={{ fontSize: TYPE.secondary.size, fontWeight: look.weight, color: look.ink }}>{label}</Text>
    </View>
  );
}
