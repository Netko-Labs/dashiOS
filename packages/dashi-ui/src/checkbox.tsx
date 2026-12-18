/**
 * The one checkbox (UI-10): a yes or no that goes with a sheet's answer or a
 * list's pick (a Switch is for a setting that acts at once). A 16 box at
 * radius 4: off, a 1.5 edge on the field's ground; on, the one "on" with an
 * onAccent tick (D587). Its words 13 (12.5 in the panel look, Settings'
 * ticks), 8 after. One Tab stop; Space or a press toggles it. Held, the box
 * deepens; disabled, the whole of it is dimmed (UI-4).
 */

import { Svg, Text, View } from "@mirinjs/metal";
import type { Look } from "./button-measures.ts";
import { useControlState } from "./control-state.tsx";
import { CHECK } from "./glyphs.ts";
import { CLEAR, onOf, pill, RADIUS, SPACE, TYPE, useColors, useSurface } from "./theme/index.ts";

/** Its measures (design.html "Checkbox"): the box, the tick, the edge, the room before the words, a row's height. */
export const CHECKBOX = { box: 16, tick: 12, edge: 1.5, gap: SPACE.m, height: 26, dot: 6 } as const;

export interface CheckboxProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  testID: string;
  disabled?: boolean;
  /** Keyboard focus is on it (`data-focused`, the gallery's state rows); real keyboard focus is Metal's ring (KB-2). */
  focused?: boolean;
  look?: Look;
  /** The box alone on screen, its label only for screen readers: a row that names it already (Calendar's "Show ‹name›"). */
  hideLabel?: boolean;
  /** A task in Notes, with the card's mark and a round tick. */
  task?: { mark: string; ink: string; onMark: string; secondary: string };
}

export function Checkbox({ label, checked, onChange, testID, disabled, focused, look = "window", hideLabel = false, task }: CheckboxProps) {
  const colors = useColors();
  const surface = useSurface();
  const state = useControlState({ disabled, focused });
  const { on, onInk } = onOf(colors);
  const fill = checked ? (state.pressed ? colors.selectionPressed : on) : state.pressed ? colors.pressed : surface.field;
  return (
    <View
      testID={testID}
      data-focused={state.focused}
      focusable={!disabled}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled: disabled === true }}
      onPress={disabled ? undefined : () => onChange(!checked)}
      onPointer={state.onPointer}
      style={{
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        // Short of room its words end in an ellipsis, never run under what is beside it.
        flexShrink: 1,
        minWidth: 0,
        gap: CHECKBOX.gap,
        minHeight: CHECKBOX.height,
        borderRadius: RADIUS.row,
        opacity: state.opacity,
        focusRingColor: colors.focusRing,
      }}
    >
      <View
        testID={`${testID}:box`}
        style={{
          width: CHECKBOX.box,
          height: CHECKBOX.box,
          flexShrink: 0,
          borderRadius: task ? pill(CHECKBOX.box) : RADIUS.check,
          borderWidth: checked ? 0 : CHECKBOX.edge,
          borderColor: checked ? CLEAR : (task?.secondary ?? colors.controlEdge),
          backgroundColor: task ? (checked ? task.mark : CLEAR) : fill,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {checked && <Svg markup={CHECK} size={CHECKBOX.tick} color={task?.onMark ?? onInk} />}
      </View>
      {!hideLabel && (
        <View style={{ flexShrink: 1, minWidth: 0 }}>
          <Text
            numberOfLines={1}
            style={{
              fontSize: look === "panel" ? TYPE.panel.body.size : TYPE.body.size,
              color: task ? (checked ? task.secondary : task.ink) : colors.text,
              ...(task && checked ? { textDecorationLine: "line-through" } : {}),
            }}
          >
            {label}
          </Text>
        </View>
      )}
    </View>
  );
}

/**
 * The box alone, for a list whose row is the control (dashi-dialog's
 * `--checklist`): a press or Space on the row ticks it, and the row carries
 * the role and the name, so the mark takes neither the keyboard nor a role of
 * its own. `round` is a pick-one list's (`--radiolist`): a circle with a dot.
 */
export function CheckMark({ checked, round = false, testID }: { checked: boolean; round?: boolean; testID: string }) {
  const colors = useColors();
  const surface = useSurface();
  const { on, onInk } = onOf(colors);
  return (
    <View
      testID={testID}
      style={{
        width: CHECKBOX.box,
        height: CHECKBOX.box,
        flexShrink: 0,
        borderRadius: round ? pill(CHECKBOX.box) : RADIUS.check,
        borderWidth: checked ? 0 : CHECKBOX.edge,
        borderColor: checked ? CLEAR : colors.controlEdge,
        backgroundColor: checked ? on : surface.field,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {checked &&
        (round ? (
          <View style={{ width: CHECKBOX.dot, height: CHECKBOX.dot, borderRadius: pill(CHECKBOX.dot), backgroundColor: onInk }} />
        ) : (
          <Svg markup={CHECK} size={CHECKBOX.tick} color={onInk} />
        ))}
    </View>
  );
}
