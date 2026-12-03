/**
 * An on/off switch for a setting that acts the moment it changes (UI-10: a
 * yes or no that goes with an answer is a Checkbox). On is the one "on"
 * (CO-1). The window look is the Mac's pill, 38 × 22, its white knob at the
 * end; the panel look is Settings' and Control Center's, 46 × 28. Off, every
 * look is hollow (D1161, CO-6): an outline in the sub, which holds 3:1 and
 * more on every ground, round a knob of the same colour, so off is an edge
 * and a shape, never a track barely apart from its card (it was a filled
 * track under a white knob, D1076). Held, it deepens; disabled, the whole
 * switch is dimmed (UI-4). The inks look is the widget area's (CO-11: a
 * control in a widget is the kit's): 36 × 20, on in the accent under a white
 * knob. With Add words and shapes (Settings › Accessibility, D1164) every
 * switch shows a mark beside its knob: a bar when on, a ring when off.
 */

import { View } from "@mirinjs/metal";
import { useSwitch } from "@mirinjs/metal-ui";
import { useContext } from "react";
import type { Look } from "./button-measures.ts";
import { ControlName } from "./control-name.ts";
import { useControlState } from "./control-state.tsx";
import { useFocusGap } from "./frosted.tsx";
import { useControlColors } from "./panel/index.ts";
import { CLEAR, KNOB, onOf, pill, SHADOW, useColors, useWordsAndShapes } from "./theme/index.ts";

/** The window look: 38 × 22, an 18 knob 2 in, off an outline 1.5. */
export const SWITCH = { width: 38, height: 22, knob: 18, inset: 2, edge: 1.5 } as const;
/** The panel look: 46 × 28, a 20 knob 4 in, off an outline 2. */
export const PANEL_SWITCH = { width: 46, height: 28, knob: 20, inset: 4, edge: 2 } as const;
/** The inks look (the widget area): 36 × 20, a 16 knob 2 in, off an outline 1.5. */
export const INKS_SWITCH = { width: 36, height: 20, knob: 16, inset: 2, edge: 1.5 } as const;
/**
 * Add words and shapes' marks (D1164), in the room the knob leaves: on, a bar `bar` wide and `tall` of the track's
 * height in the on ink; off, a ring `ring` of the height across, its line `line`, in the outline's colour.
 */
export const SWITCH_MARK = { bar: 1.5, tall: 0.4, ring: 0.36, line: 1.5 } as const;

/** Where a mark sits: centred in the room beside the knob, `size` across, in a switch of measures `m`, on or off. */
function markPlace(m: { width: number; height: number; knob: number; inset: number; edge: number }, on: boolean, size: number): { left: number; top: number } {
  const room = m.width - 2 * m.inset - m.knob;
  // Off, the outline takes its width from the inset, and what is inside is placed inside it.
  const inside = on ? 0 : m.edge;
  const left = (on ? m.inset : m.inset + m.knob) + (room - size) / 2 - inside;
  return { left, top: (m.height - size) / 2 - inside };
}

/** The mark itself: a bar on, a ring off. */
function SwitchMark({ m, on, ink }: { m: { width: number; height: number; knob: number; inset: number; edge: number }; on: boolean; ink: string }) {
  if (on) {
    const tall = m.height * SWITCH_MARK.tall;
    const at = markPlace(m, true, SWITCH_MARK.bar);
    return (
      <View
        testID="switch-mark-on"
        style={{
          position: "absolute",
          left: at.left,
          top: (m.height - tall) / 2,
          width: SWITCH_MARK.bar,
          height: tall,
          borderRadius: SWITCH_MARK.bar,
          backgroundColor: ink,
        }}
      />
    );
  }
  const ring = m.height * SWITCH_MARK.ring;
  const at = markPlace(m, false, ring);
  return (
    <View
      testID="switch-mark-off"
      style={{
        position: "absolute",
        left: at.left,
        top: at.top,
        width: ring,
        height: ring,
        borderRadius: ring / 2,
        borderWidth: SWITCH_MARK.line,
        borderColor: ink,
      }}
    />
  );
}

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
  // The behavior is metal-ui's switch: a press flips it (never while it can't be flipped), its role and its state.
  const behavior = useSwitch({ checked: on, disabled: !enabled, onCheckedChange: (next) => onChange?.(next) });
  const root = behavior.part("root");
  const shade = onOf(colors);
  const onFill = state.pressed ? colors.selectionPressed : shade.on;
  const m = look === "panel" ? PANEL_SWITCH : look === "inks" ? INKS_SWITCH : SWITCH;
  // Off is hollow in every look and on every ground (D1161): the outline and the knob in the sub (on glass, the glass
  // twin's sub, which the floor holds), the track clear; held, a soft fill.
  const offEdge = !on;
  const offInk = look === "panel" ? panel.muted : colors.textMuted;
  const gap = useFocusGap(on, shade.onInk);
  const onLit = lit && on;
  const offTrack = state.pressed ? (look === "panel" ? panel.knobOff : colors.pressed) : CLEAR;
  const track = onLit ? shade.onInk : on ? onFill : offTrack;
  const knob = !on ? offInk : look === "inks" ? KNOB : onLit ? shade.on : look === "panel" ? shade.onInk : KNOB;
  const raised = on && look === "window";
  const marked = useWordsAndShapes();
  return (
    <View
      testID={testID}
      data-focused={state.focused}
      {...root.props}
      // Tab reaches it only when asked (a pointer-only switch); one that only shows its state is not disabled.
      focusable={focusable && enabled}
      {...(name ? { accessibilityLabel: name } : {})}
      accessibilityState={{ checked: behavior.state.checked, disabled: disabled === true }}
      {...(enabled ? { onPress: () => behavior.api.toggle() } : { onPress: undefined })}
      onPointer={state.onPointer}
      style={{
        width: m.width,
        height: m.height,
        flexShrink: 0,
        borderRadius: pill(m.height),
        // The outline takes its width from the inset, so the knob sits where it does when on.
        padding: offEdge ? m.inset - m.edge : m.inset,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: on ? "flex-end" : "flex-start",
        backgroundColor: track,
        ...(offEdge ? { borderWidth: m.edge, borderColor: offInk } : {}),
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
      {marked ? <SwitchMark m={m} on={on} ink={on ? (onLit ? shade.on : shade.onInk) : offInk} /> : null}
    </View>
  );
}
