/**
 * A dropdown's panel and rows (view.tsx), shared by the bar's menu and a
 * submenu's child (sub-dropdown.tsx): the panel's place and edge, the rows
 * as `MenuRow`s, and the rows scrolling in a capped panel.
 */

import { MENU, MenuLine, MenuRow, SHADOW, type Submenu } from "@dashios/ui";
import { ScrollView, View, type ViewStyle } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { isEnabled } from "../model.ts";
import type { MenuEntry } from "../types.ts";
import { DROPDOWN, type DropdownPlace } from "./place.ts";

/** The panel: where it was placed, with the menu's edge where the compositor draws none (its width stays, so the rows don't move). */
export function panelStyle(place: DropdownPlace, edge: string): ViewStyle {
  return {
    position: "absolute",
    left: place.left,
    ...(place.top !== undefined ? { top: place.top } : {}),
    ...(place.bottom !== undefined ? { bottom: place.bottom } : {}),
    ...(place.maxHeight !== undefined ? { height: place.maxHeight } : {}),
    minWidth: DROPDOWN.minWidth,
    maxWidth: DROPDOWN.maxWidth,
    flexDirection: "column",
    borderRadius: MENU.radius,
    borderWidth: MENU.edge,
    borderColor: edge,
    shadow: SHADOW.xl,
  };
}

/** The rows as the menu's height counts them. */
export const rowKinds = <A,>(entries: readonly MenuEntry<A>[]) =>
  entries.map((entry) => (entry.kind === "separator" ? ("separator" as const) : ("item" as const)));

/**
 * A dropdown's rows: `highlight` and the submenu row whose child is open
 * (`open`) lit; the pointer lights a row, and a submenu's row tells
 * `submenu` (its child opens on a rest), a press opens it at once.
 */
export function dropdownRows<A>(
  entries: readonly MenuEntry<A>[],
  highlight: number | null,
  setHighlight: (next: (now: number | null) => number | null) => void,
  onChoose: (action: A) => void,
  submenu: Submenu | null,
): ReactNode[] {
  const ticks = entries.some((entry) => entry.kind === "item" && entry.checked !== undefined);
  // Menus never reorder, so the index is the identity.
  return entries.map((entry, index) => {
    if (entry.kind === "separator") return <MenuLine key={index} />;
    const opens = entry.items !== undefined && isEnabled(entry);
    return (
      <MenuRow
        key={index}
        testID={`menu-row:${entry.label}`}
        label={entry.label}
        {...(entry.keys && !entry.items ? { keys: entry.keys } : {})}
        ticks={ticks}
        {...(entry.checked !== undefined ? { checked: entry.checked } : {})}
        {...(entry.destructive ? { destructive: true } : {})}
        {...(entry.items ? { submenu: true } : {})}
        disabled={!isEnabled(entry)}
        lit={highlight === index || submenu?.open === index}
        onHoverChange={(hovered) => {
          setHighlight((current) => (hovered ? index : current === index ? null : current));
          submenu?.hoverRow(index, opens, hovered);
        }}
        {...(opens
          ? { onPress: () => submenu?.openNow(index) }
          : entry.action !== null
            ? { onPress: () => entry.action !== null && onChoose(entry.action) }
            : {})}
      />
    );
  });
}

/** The rows, scrolling inside the panel when it was capped (`maxHeight`). */
export function PanelRows({ rows, scrolls }: { rows: ReactNode[]; scrolls: boolean }) {
  return (
    <View style={{ ...(scrolls ? { flex: 1, minHeight: 0 } : {}), flexDirection: "column", padding: MENU.padding }}>
      {scrolls ? (
        <ScrollView testID="menu-rows" style={{ flex: 1, flexDirection: "column" }}>
          {rows}
        </ScrollView>
      ) : (
        rows
      )}
    </View>
  );
}
