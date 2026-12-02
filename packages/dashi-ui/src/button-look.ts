/**
 * How a push button is painted in each state (UI-4): a fill at rest, under
 * the pointer, and held down; its edge; its ink. The one that goes ahead is
 * the accent under white (`primary`, UI-8; by night its deep tone), red under
 * white destroys (CO-7), and a secondary button is the quiet fill with a 3:1
 * edge. Each fill goes a step deeper under the pointer and another while held
 * (OKLCH L −0.04, −0.08: D833), so white only gains (CO-14).
 * Disabled changes nothing here: the whole button is drawn at 40%
 * (`DISABLED_OPACITY`), so a disabled primary still reads as primary.
 */

import { ON_DANGER } from "./theme/colors.ts";
import type { Palette } from "./theme/palette.ts";

/** `chosen` is a pill that is the one picked (choices.tsx): the accent, since it is chosen. */
export type ButtonKind = "secondary" | "primary" | "danger" | "chosen";

export interface ButtonLook {
  fill: string;
  hover: string;
  edge: string;
  edgeWidth: number;
  ink: string;
  weight: "normal" | "semibold";
}

/**
 * The look of a `kind` button. `isDefault` gives a secondary one a 2 px edge
 * in the text colour (design.html "Button"): it is what Enter presses. Not
 * the accent, which goes ahead, and not lavender, where the keyboard is (KB-2).
 */
export function buttonLook(
  colors: Palette,
  kind: ButtonKind,
  { pressed = false, isDefault = false }: { pressed?: boolean; isDefault?: boolean } = {},
): ButtonLook {
  if (kind !== "secondary") {
    const fills = {
      danger: { rest: colors.danger, over: colors.dangerHover, held: colors.dangerPressed, ink: ON_DANGER },
      chosen: { rest: colors.selection, over: colors.selectionHover, held: colors.selectionPressed, ink: colors.onAccent },
      primary: { rest: colors.primary, over: colors.primaryHover, held: colors.primaryPressed, ink: colors.onPrimary },
    } as const;
    const { rest, over, held, ink } = fills[kind];
    const fill = pressed ? held : rest;
    return { fill, hover: pressed ? held : over, edge: fill, edgeWidth: 1, ink, weight: "semibold" };
  }
  const fill = pressed ? colors.pressed : colors.button;
  return {
    fill,
    hover: pressed ? colors.pressed : colors.separator,
    edge: isDefault ? colors.text : colors.controlEdge,
    edgeWidth: isDefault ? 2 : 1,
    ink: colors.text,
    weight: "normal",
  };
}
