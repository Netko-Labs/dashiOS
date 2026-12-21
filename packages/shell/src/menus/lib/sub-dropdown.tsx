/**
 * A submenu's child in the shell's dropdown (view.tsx): its own panel,
 * beside the row that opened it, first row level with it, on the left when
 * there is no room on the right (a status item's menu at the screen's
 * edge; @dashios/ui `placeSubmenu`). While it is open the keys move in it:
 * ↑ ↓ light its rows, Return or Space chooses, ← or Esc closes it.
 */

import { CLEAR, Frosted, menuHeight, placeSubmenu, rowTop, type Size, type Submenu, useColors, useTextSize } from "@dashios/ui";
import { useWindowGlass } from "@mirinjs/metal";
import { useState } from "react";
import { stepHighlight } from "../model.ts";
import type { MenuEntry } from "../types.ts";
import { dropdownRows, PanelRows, panelStyle, rowKinds } from "./dropdown-rows.tsx";
import { DROPDOWN } from "./place.ts";

/** The open child's rows, if a child is open. */
const openChild = <A,>(entries: readonly MenuEntry<A>[], submenu: Submenu): readonly MenuEntry<A>[] | null => {
  const row = submenu.open === null ? undefined : entries[submenu.open];
  return row?.kind === "item" && row.items ? row.items : null;
};

/** A key while a child is open: true when the child took it. */
export function childKey<A>(key: string, entries: readonly MenuEntry<A>[], submenu: Submenu, onChoose: (action: A) => void): boolean {
  const child = openChild(entries, submenu);
  if (child === null) return false;
  if (key === "up" || key === "down") submenu.setLit(stepHighlight(child, submenu.lit, key));
  else if (key === "left" || key === "escape") submenu.close();
  else if (key === "enter" || key === "space") {
    const row = submenu.lit === null ? undefined : child[submenu.lit];
    if (row?.kind === "item" && row.action !== null) onChoose(row.action);
  }
  return true;
}

export function ChildDropdown<A>({
  entries,
  parent,
  room,
  submenu,
  onChoose,
}: {
  entries: readonly MenuEntry<A>[];
  /** The parent panel's top-left and width, in the surface. */
  parent: { x: number; y: number; width: number };
  room: Size;
  submenu: Submenu;
  onChoose: (action: A) => void;
}) {
  const colors = useColors();
  const glass = useWindowGlass().available;
  const size = useTextSize();
  const [width, setWidth] = useState<number>(DROPDOWN.minWidth);
  const child = openChild(entries, submenu);
  if (child === null || submenu.open === null) return null;
  const at = placeSubmenu(parent, rowTop(rowKinds(entries), submenu.open, size), { width, height: menuHeight(rowKinds(child), size) }, room);
  const light = (next: (now: number | null) => number | null): void => {
    const lit = next(submenu.lit);
    submenu.setLit(lit);
    if (lit !== null) submenu.hoverChild();
  };
  return (
    <Frosted
      level="regular"
      occlude
      testID="menu-panel:child"
      accessibilityRole="menu"
      onHoverChange={(over) => over && submenu.hoverChild()}
      onLayout={(bounds) => setWidth((now) => (Math.round(bounds.width) === now ? now : Math.round(bounds.width)))}
      style={panelStyle({ left: at.x, top: at.y }, glass ? CLEAR : colors.menuEdge)}
    >
      <PanelRows rows={dropdownRows(child, submenu.lit, light, onChoose, null)} scrolls={false} />
    </Frosted>
  );
}
