/**
 * The keyboard for a control that steps through values: a pop-up button's
 * options, a slider's notches (KB-1). The behavior is metal-ui's `StepKeys`
 * (Metal hands a focused view only Space and Return, so the control lays a
 * `focusGroup` over itself, one stop per value, `selectsOnFocus`: Tab
 * reaches the stop of the value it shows, an arrow moves to the next stop and
 * presses it, Space or Return press the stop it is on; a value that changes
 * some other way makes a new group). Dashi's part is the look and the names:
 * the ring in the control's radius and colour, and the stops as one list box
 * a screen reader names, `‹testID›:keys` holding `‹testID›:key:‹n›`.
 */

import { View } from "@mirinjs/metal";
import { StepKeys as Stops, type StepKeysProps as StopsProps } from "@mirinjs/metal-ui/behaviors";

export interface StepKeysProps {
  /** One label per value, in order: what a screen reader reads for its stop. */
  labels: readonly string[];
  /** The shown value's place in `labels`; -1 when it is none of them. */
  index: number;
  /** An arrow reached the stop at `index`: take its value. */
  onStep: (index: number) => void;
  /** Space or Return (or a click) on the shown value's stop. */
  onActivate?: StopsProps["onActivate"];
  /** The control's corner radius, for the ring. */
  radius: number;
  ringColor: string;
  testID: string;
  /** The covering stop's handle: where the keyboard goes back after a menu the control opened. */
  coverRef?: (handle: unknown) => void;
}

const COVER = { position: "absolute", left: 0, top: 0, right: 0, bottom: 0 } as const;

export function StepKeys({ testID, ...stops }: StepKeysProps) {
  return (
    // The list box a screen reader hears; metal-ui's group inside it names its stops `‹testID›:key:‹n›`.
    <View testID={`${testID}:keys`} accessibilityRole="listbox" style={COVER}>
      <Stops {...stops} testID={`${testID}:key`} />
    </View>
  );
}
