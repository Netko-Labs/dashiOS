/**
 * One selection look (docs/design.html, CO-9; decisions.md D834, D1105, D1220):
 * a chosen row in a list, a table or a sidebar sits by day on a 20 % wash of
 * the accent under the text, and by night on the accent's deep tone under
 * white, never a dim wash (CO-14). A shape says it too, never the wash alone:
 * by day a bar at the row's left edge (`ChosenBar`), and on a row that is a
 * choice of one in a picker or the launcher (a pick row, the launcher's rows,
 * Force Quit's list) a tick at its end (`ChosenTick`), by day and by night. A
 * sidebar's row is a place, not a pick: the bar alone. Selected text in a field is the same accent, washed
 * deeper by day under the field's own words, and by night the deep tone under
 * white (`textSelection`, `TextSelectionLook`). In a window without focus the
 * selection is neutral (theme/on-glass.ts), and so are its bar and tick.
 */

import { Svg, TextInputDefaults, useHostProtocol, View } from "@mirinjs/metal";
import { type ReactNode, useContext } from "react";
import { CHECK } from "./glyphs.ts";
import { CLEAR, RADIUS, SPACE, useColors, useDark, WindowFocusContext } from "./theme/index.ts";
import type { Palette } from "./theme/palette.ts";

/** The chosen row's bar (CO-9, D1105): 4 wide, 2 in from the row's left edge, 8 in from its top and foot. */
export const CHOSEN_BAR = { width: 4, left: SPACE.xxs, inset: SPACE.m } as const;
/** The chosen row's tick at its end (CO-9, D1105). */
export const CHOSEN_TICK = 12;

/**
 * By day, the bar at a chosen row's left edge, in the accent's ink (6:1 on the wash, where the wash is 1.45:1 on
 * the rows round it); by night none, the deep tone says it. Without focus it is the sub: a shape, never "on". The
 * row that draws it is its first child's box (`position: "relative"`); a short row passes a smaller `inset`, and a
 * row whose first mark sits at its very edge (Settings' pills) a `left` outside it. A
 * table's row keeps the wash alone: its first column starts 5 in, where the bar would sit on its words.
 */
export function ChosenBar({ testID, inset = CHOSEN_BAR.inset, left = CHOSEN_BAR.left }: { testID?: string; inset?: number; left?: number }) {
  const colors = useColors();
  const dark = useDark();
  const focused = useContext(WindowFocusContext);
  if (dark) return null;
  return (
    <View
      {...(testID !== undefined ? { testID } : {})}
      style={{
        position: "absolute",
        left,
        top: inset,
        bottom: inset,
        width: CHOSEN_BAR.width,
        borderRadius: RADIUS.thumb,
        backgroundColor: focused ? colors.accentInk : colors.textMuted,
      }}
    />
  );
}

/** A chosen row's tick at its end: the accent's ink by day, white on the deep tone by night, the sub without focus. */
export function ChosenTick({ testID }: { testID?: string }) {
  const colors = useColors();
  const dark = useDark();
  const focused = useContext(WindowFocusContext);
  const ink = !focused ? colors.textMuted : dark ? colors.onSelection : colors.accentInk;
  return (
    <View {...(testID !== undefined ? { testID } : {})} style={{ flexShrink: 0 }}>
      <Svg markup={CHECK} size={CHOSEN_TICK} color={ink} />
    </View>
  );
}

/** A row's colors, selected or not: its ground and hover, its words, its quiet words, its glyphs. */
export interface RowLook {
  ground: string;
  hover: string;
  ink: string;
  quiet: string;
  glyph: string;
}

/** How a list, table or sidebar row is coloured: on the chosen row every word and glyph is `onSelection`; at rest, glyphs are muted (CO-2). */
export function rowLook(colors: Palette, selected: boolean): RowLook {
  return selected
    ? { ground: colors.selectionWash, hover: colors.selectionWash, ink: colors.onSelection, quiet: colors.onSelection, glyph: colors.onSelection }
    : { ground: CLEAR, hover: colors.button, ink: colors.text, quiet: colors.textMuted, glyph: colors.textMuted };
}

/**
 * A menu's target (decisions.md D1795, the approved menus' `.tgt`): the row a right click opened a menu for wears
 * a ring while its menu is open, 2 of the accent (`selection`), 2 out, round with the row: the focus ring's own
 * geometry (mirin's `focusRingShown`), so no row draws a ring by hand. The chosen row keeps its own fill; the ring
 * says which row the menu acts on, chosen or not, and goes when the menu closes. A row spreads `shown` as
 * `focusRingShown` and puts `color` in its style as `focusRingColor` (the focus ring's colour while it isn't one).
 */
export interface TargetRing {
  shown: boolean;
  color: string;
}

export function targetRing(colors: Palette, target: boolean): TargetRing {
  return { shown: target, color: target ? colors.selection : colors.focusRing };
}

/**
 * Every text field below it draws its selected text on `textSelection` (CO-9), in the live palette: by day under
 * the field's own words, by night in white (`onSelection`, decisions.md D866), to a host that draws a selection's
 * words (`selectedText`; an older one keeps the field's words). A surface's root puts it around its tree once.
 */
export function TextSelectionLook({ children }: { children: ReactNode }) {
  const colors = useColors();
  const dark = useDark();
  const host = useHostProtocol();
  const white = dark && host?.selectedText === true;
  const value = white ? { selectionColor: colors.textSelection, selectionTextColor: colors.onSelection } : { selectionColor: colors.textSelection };
  return <TextInputDefaults.Provider value={value}>{children}</TextInputDefaults.Provider>;
}
