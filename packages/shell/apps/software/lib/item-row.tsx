/**
 * One row for every list in Packages (D1584; the Packages board, `Main.dc.html`): the icon (`ROW.icon`), a gap
 * (`ROW.gap`), the words, and a fixed action column (`ROW.action`, its least width: a longer label such as Settings… widens it rather than clipping, D1587), so every row's words start and its button ends
 * at the same place, apps, packages and applets alike. The words are three lines, each one line that ends in "…":
 * the name (semibold) with its badges after it on the same line (pills that never wrap or shrink: the name gives
 * way first); the summary; and the maker, or the state ("Installed · 0.3.0" in success's ink). Pressing the words
 * or the icon opens the item's page; the action column is the row's one button (Get, Open, Update) or its progress.
 */

import { BUTTON, SPACE, TYPE, useColors, WEIGHT } from "@dashios/ui";
import { Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";

/** The row's measures: the icon, its least height, the gap after the icon, the action column, a badge's mark. */
export const ROW = {
  icon: 44,
  minHeight: 60,
  /** A row's content from the card's outer edge: the card's 1 px edge and the row's 12. */
  inset: SPACE.inset + SPACE.px,
  gap: SPACE.inset + SPACE.px,
  /** As wide as a button at its least (`BUTTON.window.least`): Get, Open and Update fill it. */
  action: BUTTON.window.least,
  /** Flathub's check and Dashi's seal beside a name. */
  mark: 13,
} as const;

export interface ItemRowProps {
  testID: string;
  /** The words' and icon's press target (the item's page). */
  openTestID?: string;
  /** None for a row with no page (Dashi's own update). */
  onOpen?: () => void;
  icon: ReactNode;
  name: string;
  /** After the name, on its line: pills and marks, each kept whole. */
  badges?: ReactNode;
  summary?: string | null;
  /** The third line: the maker, a version, where it comes from, or the state. */
  line?: string | null;
  lineTone?: "muted" | "success" | "error";
  /** The action column's content; the column keeps its least width when there is none. */
  action?: ReactNode;
  /** A right-click anywhere on the row (its menu, row-menu.ts). */
  onMenu?: (point: { x: number; y: number }) => void;
}

export function ItemRow({ testID, openTestID, onOpen, icon, name, badges, summary, line, lineTone = "muted", action, onMenu }: ItemRowProps) {
  const colors = useColors();
  const lineColour = lineTone === "success" ? colors.success : lineTone === "error" ? colors.error : colors.textMuted;
  return (
    <View
      testID={testID}
      {...(onMenu ? { onContextMenu: onMenu } : {})}
      style={{ flexDirection: "row", alignItems: "center", gap: ROW.gap, minHeight: ROW.minHeight, paddingHorizontal: SPACE.inset, paddingVertical: SPACE.m }}
    >
      <View
        {...(openTestID === undefined ? {} : { testID: openTestID })}
        {...(onOpen === undefined ? {} : { focusable: true, accessibilityRole: "button" as const, accessibilityLabel: name, onPress: onOpen })}
        style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: ROW.gap }}
      >
        <View style={{ width: ROW.icon, height: ROW.icon, flexShrink: 0, alignItems: "center", justifyContent: "center" }}>{icon}</View>
        <View style={{ flex: 1, minWidth: 0, flexDirection: "column", gap: SPACE.xxs }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.s, minWidth: 0 }}>
            <View style={{ flexShrink: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ fontSize: TYPE.body.size, lineHeight: TYPE.body.line, fontWeight: WEIGHT.semibold, color: colors.text }}>
                {name}
              </Text>
            </View>
            {badges}
          </View>
          {summary ? <Line text={summary} colour={colors.textMuted} /> : null}
          {line ? <Line text={line} colour={lineColour} /> : null}
        </View>
      </View>
      <View style={{ minWidth: ROW.action, flexShrink: 0, flexDirection: "row", alignItems: "center", justifyContent: "flex-end" }}>{action}</View>
    </View>
  );
}

function Line({ text, colour }: { text: string; colour: string }) {
  return (
    <Text numberOfLines={1} style={{ fontSize: TYPE.secondary.size, lineHeight: TYPE.secondary.line, color: colour }}>
      {text}
    </Text>
  );
}

/** A badge kept whole beside a name: it never wraps and never shrinks. */
export function Whole({ children }: { children: ReactNode }) {
  return <View style={{ flexShrink: 0, flexDirection: "row", alignItems: "center" }}>{children}</View>;
}
