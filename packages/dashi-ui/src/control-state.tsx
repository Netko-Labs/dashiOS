/**
 * The states a control draws (docs/design.html, UI-4): hover (Metal's own
 * `hoverBackgroundColor`), pressed, focused, and disabled. The press is
 * metal-ui's (`useControlState`): Metal has no pressed state of its own, so
 * a control learns it from `onPointer`, down presses it and up (anywhere:
 * Metal keeps the pointer until the button lifts) lets go. Dashi's part:
 * disabled is the whole control at 40%, so a disabled primary button still
 * reads as primary, and the gallery shows a control pressed or focused
 * without touching it (`ShowStates`).
 *
 * Focused: a control takes `focused` and sets `data-focused` on its view;
 * the ring itself is Metal's, drawn only after the keyboard (KB-2).
 */

import type { PointerInfo } from "@mirinjs/metal";
import { useControlState as useControl } from "@mirinjs/metal-ui/behaviors";
import { isHeld as heldAfter } from "@mirinjs/metal-ui/kernel";
import { createContext, createElement, type ReactNode, useContext } from "react";

/** A disabled control is drawn whole at this opacity (UI-4). */
export const DISABLED_OPACITY = 0.4;

export interface ShownStates {
  pressed?: boolean;
  focused?: boolean;
}

const Shown = createContext<ShownStates>({});

/** Every control under it draws as pressed or focused: the Components gallery's state rows. */
export function ShowStates({ pressed, focused, children }: ShownStates & { children?: ReactNode }): ReactNode {
  return createElement(Shown.Provider, { value: { pressed, focused } }, children);
}

export interface ControlState {
  pressed: boolean;
  focused: boolean;
  /** For the control's view: the press, while it lasts. Absent when the control is disabled. */
  onPointer?: (event: PointerInfo) => void;
  /** For the control's view: the whole control dimmed when it is disabled. */
  opacity?: number;
}

/** Whether a pointer phase holds the control down: a capture's phases come from a press, so only `up` lets go. */
export function isHeld(phase: PointerInfo["phase"]): boolean {
  return heldAfter(phase, true);
}

/** A control's pressed and focused state, and what its view needs to follow the press. */
export function useControlState({ disabled, focused }: { disabled?: boolean; focused?: boolean } = {}): ControlState {
  const shown = useContext(Shown);
  const isDisabled = disabled === true;
  const control = useControl({ disabled: isDisabled });
  return {
    pressed: !isDisabled && (control.flags.pressed || shown.pressed === true),
    focused: focused === true || shown.focused === true,
    ...(isDisabled ? { opacity: DISABLED_OPACITY } : { onPointer: control.props.onPointer }),
  };
}
