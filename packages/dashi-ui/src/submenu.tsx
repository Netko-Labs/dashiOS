/**
 * A submenu's child (popup-menu.tsx `MenuSubmenu`): the state of the one
 * child a menu has open, and the child's card beside its row. The pointer
 * resting on a submenu's row for `SUBMENU_DELAY_MS` opens its child, and
 * resting on another row of the parent as long closes it, so a pointer on
 * its way across a row to the child doesn't lose it; on the child it stays.
 * A click, → or Return opens it at once, its first row lit from the keys;
 * ← or Esc closes it and the keyboard goes back to its row, which stays lit
 * while the child is open. The bar's menus share the state (menus/lib/view.tsx).
 */

import { View } from "@mirinjs/metal";
import { useEffect, useRef, useState } from "react";
import { litAfter, MENU, menuHeight, placeSubmenu, rowTop, type Size } from "./menu-place.ts";
import { isSeparator, type MenuEntry, MenuKeysContext, MenuList, tidyEntries } from "./popup-menu.tsx";
import { useTextSize } from "./theme/index.ts";

/** How long the pointer rests on a row before a child opens or closes (the Mac's). */
export const SUBMENU_DELAY_MS = 200;

export interface Submenu {
  /** The row whose child is open, by its place among the parent's drawn rows. */
  open: number | null;
  /** The child's lit row, by its place among its drawn rows. */
  lit: number | null;
  setLit(row: number | null): void;
  /** The pointer came onto a parent's row (`over`) or left it; `opens`: that row has a child that can open. */
  hoverRow(row: number, opens: boolean, over: boolean): void;
  /** The pointer is on the child: it stays open. */
  hoverChild(): void;
  /** Open `row`'s child now (a click, → or Return), with `lit` lit. */
  openNow(row: number, lit?: number | null): void;
  close(): void;
}

export function useSubmenu(): Submenu {
  const [state, setState] = useState<{ open: number | null; lit: number | null }>({ open: null, lit: null });
  const latest = useRef(state);
  latest.current = state;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<number | null | undefined>(undefined);
  const cancel = (): void => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    pending.current = undefined;
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: the timer is put out once, as the menu goes
  useEffect(() => cancel, []);
  const later = (open: number | null): void => {
    cancel();
    if (latest.current.open === open) return;
    pending.current = open;
    timer.current = setTimeout(() => {
      timer.current = null;
      pending.current = undefined;
      setState({ open, lit: null });
    }, SUBMENU_DELAY_MS);
  };
  return {
    open: state.open,
    lit: state.lit,
    setLit: (lit) => setState((now) => (now.lit === lit ? now : { ...now, lit })),
    hoverRow: (row, opens, over) => {
      if (over) later(opens ? row : null);
      else if (pending.current === row) cancel();
    },
    hoverChild: cancel,
    openNow: (row, lit = null) => {
      cancel();
      setState({ open: row, lit });
    },
    close: () => {
      cancel();
      setState({ open: null, lit: null });
    },
  };
}

/** The rows a child's keys can light: not a separator, not a disabled row. */
export const usableRows = (entries: readonly MenuEntry[]): boolean[] => tidyEntries(entries).map((row) => !isSeparator(row) && row.disabled !== true);

/** The child's first row the keys can light (→ or Return opens it so). */
export const firstUsable = (entries: readonly MenuEntry[]): number | null => litAfter(usableRows(entries), null, 1);

/**
 * The open child of a menu drawn at `parent` (its top-left and width) in a
 * window `room` big: its rows beside the parent's row `open`, which
 * `parentRows` (the parent's drawn rows) say where it is. A click on its row
 * closes the whole menu (`onChoose`) before the row's own `onPress`.
 */
export function SubmenuCard({
  parent,
  parentRows,
  submenu,
  room,
  testID,
  onChoose,
}: {
  parent: { x: number; y: number; width: number };
  parentRows: readonly MenuEntry[];
  submenu: Submenu;
  room: Size;
  testID: string;
  onChoose: () => void;
}) {
  const [width, setWidth] = useState<number>(MENU.minWidth);
  const size = useTextSize();
  const row = submenu.open === null ? undefined : parentRows[submenu.open];
  if (row === undefined || isSeparator(row) || row.items === undefined) return null;
  const kinds = parentRows.map((entry) => (isSeparator(entry) ? ("separator" as const) : ("item" as const)));
  const childKinds = tidyEntries(row.items).map((entry) => (isSeparator(entry) ? ("separator" as const) : ("item" as const)));
  const at = placeSubmenu(parent, rowTop(kinds, submenu.open ?? 0, size), { width, height: menuHeight(childKinds, size) }, room);
  return (
    <View
      style={{ position: "absolute", left: at.x, top: at.y }}
      onHoverChange={(over) => over && submenu.hoverChild()}
      onLayout={(bounds) => setWidth((now) => (now === bounds.width ? now : bounds.width))}
    >
      {/* The child's rows take no keyboard of their own: the parent's keys move its light (open-menu.tsx). */}
      <MenuKeysContext.Provider value={null}>
        <MenuList
          items={row.items}
          testID={`${testID}:${row.label}:items`}
          lit={submenu.lit}
          onLit={(lit) => {
            submenu.setLit(lit);
            if (lit !== null) submenu.hoverChild();
          }}
          onChoose={onChoose}
        />
      </MenuKeysContext.Provider>
    </View>
  );
}
