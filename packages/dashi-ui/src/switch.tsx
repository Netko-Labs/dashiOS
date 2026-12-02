/**
 * An on/off switch for a setting that acts the moment it changes (UI-10: a
 * yes or no that goes with an answer is a Checkbox). On is the one "on"
 * (CO-1). The window look is the Mac's pill, 38 × 22, its white knob at the
 * end; the panel look is Settings' and Control Center's, 46 × 28. Off, both
 * fill their track under a white knob (on glass, an outline: CO-6). Held, it deepens; disabled, the
 * whole switch is dimmed (UI-4). The inks look is the widget area's (CO-11:
 * a control in a widget is the kit's): 36 × 20, on in the accent under a
 * white knob, off on the line.
 */

import { View } from "@mirinjs/metal";
import { useContext } from "react";
import type { Look } from "./button-measures.ts";
import { ControlName } from "./control-name.ts";
import { useControlState } from "./control-state.tsx";
import { useFocusGap, useOnGlass } from "./frosted.tsx";
import { useControlColors } from "./panel/index.ts";
import { CLEAR, KNOB, onOf, pill, SHADOW, useColors } from "./theme/index.ts";

/** The window look: 38 × 22, an 18 knob 2 in. */
export const SWITCH = { width: 38, height: 22, knob: 18, inset: 2 } as const;
/** The panel look: 46 × 28, a 20 knob 4 in, an off track's outline 2. */
export const PANEL_SWITCH = { width: 46, height: 28, knob: 20, inset: 4, edge: 2 } as const;
/** The inks look (the widget area): 36 × 20, a 16 knob 2 in. */
export const INKS_SWITCH = { width: 36, height: 20, knob: 16, inset: 2 } as const;

export interface SwitchProps {
  on: boolean;
  testID: string;
  /** Without it the switch only shows its state (a launcher row, where Space flips it). */
  onChange?: (on: boolean) => void;
  disabled?: boolean;
  /** Keyboard focus is on it (`data-focused`, the gallery's state rows); real keyboard focus is Metal's ring (KB-2). */
  focused?: boolean;
  /** Tab reaches a switch that can be flipped (KB-1); `false` leaves it to the pointer. */
  focusable?: boolean;
  /** What it turns on, for screen readers and agents; by default the label of the `Row` it is in. */
  label?: string;
  /** The window look, the panel look, or the widget area's inks. */
  look?: Look | "inks";
  /** The panel look on a lit tile (Control Center's page header, on): on, its track the on ink and its knob the on colour. */
  lit?: boolean;
}

export function Switch({ on, testID, onChange, disabled, focused, focusable = true, label, look = "window", lit = false }: SwitchProps) {
  const colors = useColors();
  const panel = useControlColors();
  const fromRow = useContext(ControlName);
  const name = label ?? fromRow;
  const state = useControlState({ disabled, focused });
  const enabled = onChange !== undefined && disabled !== true;
  const shade = onOf(colors);
  const onFill = state.pressed ? colors.selectionPressed : shade.on;
  const m = look === "panel" ? PANEL_SWITCH : look === "inks" ? INKS_SWITCH : SWITCH;
  const glass = useOnGlass() !== null;
  // Off on a card or a window, both looks fill the track under a white knob, as the Mochi frames draw Settings'
  // (D1076); on glass an off switch is the glass edge only (CO-6), the panel look's outline 2 under its muted knob.
  const offEdge = look !== "inks" && glass && !on;
  const edgeWidth = look === "panel" ? PANEL_SWITCH.edge : 1;
  const gap = useFocusGap(on, shade.onInk);
  const onLit = lit && on;
  const glassTrack = look === "panel" ? (state.pressed ? panel.knobOff : CLEAR) : state.pressed ? colors.pressed : CLEAR;
  const offTrack = glass ? glassTrack : state.pressed ? colors.pressed : colors.track;
  const track = look === "inks" ? (on ? onFill : colors.separator) : onLit ? shade.onInk : on ? onFill : offTrack;
  const knob = look === "inks" ? KNOB : onLit ? shade.on : look === "panel" ? (on ? shade.onInk : glass ? panel.muted : KNOB) : KNOB;
  const raised = look === "window" || (look === "panel" && !on && !glass);
  return (
    <View
      testID={testID}
      data-focused={state.focused}
      focusable={focusable && enabled}
      accessibilityRole="switch"
      {...(name ? { accessibilityLabel: name } : {})}
      accessibilityState={{ checked: on, disabled: disabled === true }}
      {...(enabled ? { onPress: () => onChange?.(!on) } : {})}
      onPointer={state.onPointer}
      style={{
        width: m.width,
        height: m.height,
        flexShrink: 0,
        borderRadius: pill(m.height),
        // The outline takes its width from the inset, so the knob sits where it does when on.
        padding: offEdge ? m.inset - edgeWidth : m.inset,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: on ? "flex-end" : "flex-start",
        backgroundColor: track,
        ...(offEdge ? { borderWidth: edgeWidth, borderColor: look === "panel" ? (panel.edge ?? panel.muted) : colors.controlEdge } : {}),
        ...gap,
        opacity: state.opacity,
        focusRingColor: colors.focusRing,
      }}
    >
      <View
        style={{
          width: m.knob,
          height: m.knob,
          borderRadius: pill(m.knob),
          backgroundColor: knob,
          ...(raised ? { shadow: SHADOW.sm } : {}),
        }}
      />
    </View>
  );
}
