/**
 * Figures of one width (TY-4, decisions.md D1101): wherever a number changes (a clock, a countdown, a level) or
 * numbers line up (a table's column, a card of facts), its figures are tabular, OpenType `tnum`, so a ticking count
 * keeps its place and a column has one edge. Words are unchanged: only the figures take it. Sent only to a host
 * that draws it (`tabularFigures`, mirin): an older one refuses a tree with it, and draws its own figures.
 */

import { Text, type TextProps, type TextStyle, useHostProtocol } from "@mirinjs/metal";

/** The style that asks for tabular figures. */
const TABULAR: Pick<TextStyle, "fontVariant"> = Object.freeze({ fontVariant: ["tabular-nums"] as const });
const NONE: Pick<TextStyle, "fontVariant"> = Object.freeze({});

/** Tabular figures for a host that says it draws them; nothing for any other. */
export function figuresFor(tabularFigures: boolean): Pick<TextStyle, "fontVariant"> {
  return tabularFigures ? TABULAR : NONE;
}

/** Tabular figures on this surface's host, spread into a text's style: `style={{ ...figures, fontSize }}`. */
export function useFigures(): Pick<TextStyle, "fontVariant"> {
  return figuresFor(useHostProtocol()?.tabularFigures === true);
}

/** A text whose figures are tabular where the host draws them (a clock, a countdown, a value in a column). */
export function FigureText({ style, ...props }: TextProps) {
  const figures = useFigures();
  return <Text {...props} style={{ ...style, ...figures }} />;
}
