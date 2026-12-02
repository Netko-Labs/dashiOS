/**
 * One selection look (docs/design.html, CO-9; decisions.md D834): a chosen row
 * in a list, a table or a sidebar sits by day on a 20 % wash of the accent
 * under the text, and by night on the accent's deep tone under white, never a
 * dim wash (CO-14). There is no bar. Selected text in a field is the same
 * accent, washed deeper by day under the field's own words, and by night the
 * deep tone under white (`textSelection`, `TextSelectionLook`). In a window
 * without focus the selection is neutral (theme/on-glass.ts).
 */

import { TextInputDefaults, useHostProtocol } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { CLEAR, useColors, useDark } from "./theme/index.ts";
import type { Palette } from "./theme/palette.ts";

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
