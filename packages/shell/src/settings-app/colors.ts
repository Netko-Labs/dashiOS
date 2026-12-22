/**
 * The palette the panes paint their own parts with, in Control Center's
 * tokens (docs/design.html, "Settings"): @dashios/ui's names, so a pane's
 * words, hairlines and fills follow the cards they sit on. Text is the off
 * tile's ink, quieter text the muted ink (Ristretto's sub), hairlines and
 * tracks the line, a secondary fill the knob's, "chosen" the accent (it is
 * on), and the ring lavender (KB-2). The primary button is the accent under
 * white, as everywhere (SE-2, UI-8); the roles' colours (error, warning,
 * success, the agents') stay @dashios/ui's.
 */

import { type Palette, useControlColors, useColors as usePalette } from "@dashios/ui";

export function useColors(): Palette {
  const palette = usePalette();
  const colors = useControlColors();
  return {
    ...palette,
    text: colors.offInk,
    textMuted: colors.muted,
    separator: colors.line,
    button: colors.knobOff,
    track: colors.line,
    selection: colors.on,
    focusRing: colors.focus,
  };
}
