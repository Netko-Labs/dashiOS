/**
 * A menu at a point (a right-click, a pop-up button): a click on a row or
 * anywhere else closes it, and so does Esc. It stays inside the window,
 * flipped to the other side of the point when it would run off, or (with
 * `flip` false) slid back in (PA-9, menu-place.ts); one taller than the
 * window is as tall as the window allows, and its rows scroll; one wider
 * than the window is as wide as it allows, its labels ending in an
 * ellipsis. With `anchor` "end", `x` is where its right edge goes (a menu
 * hung from a toolbar's "…" at the window's right), at the width it is
 * drawn, and it keeps under the button, its rows scrolling, while four
 * rows fit there. A submenu's row opens its child beside it (submenu.tsx);
 * while the child is open the keys move in it.
 */

import { View, type WindowKeyInfo } from "@mirinjs/metal";
import type { FocusTarget } from "@mirinjs/metal-ui/behaviors";
import { useState } from "react";
import { keyInputFor } from "./keys.ts";
import { type MenuKeys, useMenuKeys } from "./menu-keys.ts";
import { hungHeight, litAfter, MENU, type MenuRowKind, menuFits, menuHeight, menuMaxWidth, placeMenu, type Size } from "./menu-place.ts";
import { isSeparator, isSubmenu, type MenuEntry, MenuKeysContext, MenuList, tidyEntries } from "./popup-menu.tsx";
import { firstUsable, type Submenu, SubmenuCard, usableRows, useSubmenu } from "./submenu.tsx";
import { useTextSize } from "./theme/index.ts";

/** A press around the menu closes it (a group named so, not a nameless button holding the menu); a right press goes on to what is under it, so one right click elsewhere opens that place's menu (mirin's passRightPress). */
const closesAround = (onClose: () => void) =>
  ({ accessibilityRole: "group", accessibilityLabel: "Close menu", onPress: onClose, onContextMenu: onClose, passRightPress: true }) as const;

/** Where an open menu's window keys arrive: a view with no size (as a KeySink is). */
const KEYS_VIEW = { position: "absolute", left: 0, top: 0, width: 0, height: 0 } as const;

interface PopupMenuProps {
  x: number;
  y: number;
  items: readonly MenuEntry[];
  onClose: () => void;
  testID?: string;
  minWidth?: number;
  /** At most this wide: longer labels end in an ellipsis. */
  maxWidth?: number;
  flip?: boolean;
  anchor?: "start" | "end";
}

export function PopupMenu(props: PopupMenuProps) {
  return <OpenMenu {...props} />;
}

/** The child of drawn row `index`, when it has one that can open. */
const childOf = (rows: readonly MenuEntry[], index: number | null) => {
  const row = index === null ? undefined : rows[index];
  return row !== undefined && !isSeparator(row) && isSubmenu(row) && !row.disabled ? row.items : null;
};

/**
 * The window's keys for a menu that may have a child open: while one is,
 * ↑ ↓ move in it, Return picks its row, ← and Esc close it; else → and
 * Return on a submenu's row open its child, and the rest is the menu's.
 */
function submenuKeys(rows: readonly MenuEntry[], keys: MenuKeys, submenu: Submenu, onClose: () => void) {
  return (event: WindowKeyInfo): void => {
    const key = keyInputFor(event);
    const side = event.key === "left" || event.key === "right" ? event.key : null;
    const child = childOf(rows, submenu.open);
    if (child !== null && submenu.open !== null) {
      if (key?.kind === "escape" || side === "left") {
        keys.light(submenu.open);
        submenu.close();
      } else if (key?.kind === "up" || key?.kind === "down") submenu.setLit(litAfter(usableRows(child), submenu.lit, key.kind === "up" ? -1 : 1));
      else if (key?.kind === "enter" && submenu.lit !== null) {
        const row = tidyEntries(child)[submenu.lit];
        if (row !== undefined && !isSeparator(row) && !isSubmenu(row) && !row.disabled) {
          onClose();
          row.onPress();
        }
      }
      return;
    }
    const lit = keys.current();
    const opens = childOf(rows, lit);
    if (opens !== null && lit !== null && (side === "right" || key?.kind === "enter")) submenu.openNow(lit, firstUsable(opens));
    else keys.onWindowKey(event);
  };
}

/** How the keys see the drawn rows: a separator or a disabled row can't be lit. */
const keyRows = (rows: readonly MenuEntry[]) =>
  rows.map((row) => (isSeparator(row) ? { label: "", usable: false } : { label: row.label, usable: row.disabled !== true }));

/**
 * `PopupMenu`, and for a control that opened it (a pop-up button) where the
 * keyboard goes back when it closes.
 */
export function OpenMenu({
  x,
  y,
  items,
  onClose,
  testID = "menu",
  minWidth = MENU.minWidth,
  maxWidth,
  flip = true,
  anchor = "start",
  returnFocusTo,
}: PopupMenuProps & { returnFocusTo?: { current: FocusTarget | null } }) {
  const [room, setRoom] = useState<Size>({ width: 0, height: 0 });
  const [width, setWidth] = useState<number | null>(null);
  const rows = tidyEntries(items);
  // It opens on the ticked row (a pop-up button's choice), the keyboard on it.
  const ticked = rows.findIndex((row) => !isSeparator(row) && row.checked === true);
  const keys = useMenuKeys({
    rows: keyRows(rows),
    ticked: ticked < 0 ? null : ticked,
    onClose,
    onPick: (index) => {
      const row = rows[index];
      if (row === undefined || isSeparator(row) || row.disabled || isSubmenu(row)) return;
      onClose();
      row.onPress();
    },
    ...(returnFocusTo ? { returnFocusTo } : {}),
  });
  const kinds = rows.map((entry): MenuRowKind => (isSeparator(entry) ? "separator" : "item"));
  // Taller than the window, it fits the window and its rows scroll.
  const full = menuHeight(kinds, useTextSize());
  // Hung from a button, it keeps under the button and scrolls rather than slide up over it.
  const height = anchor === "end" ? hungHeight(full, y, room.height) : menuFits(full, room.height);
  const widest = menuMaxWidth(maxWidth, room.width);
  const drawn = width ?? minWidth;
  const at = placeMenu({ x: anchor === "end" ? x - drawn : x, y }, { width: drawn, height }, room, flip);
  const submenu = useSubmenu();
  return (
    <View
      occlude
      testID={`${testID}:away`}
      {...closesAround(onClose)}
      onLayout={(bounds) =>
        setRoom((now) => (now.width === bounds.width && now.height === bounds.height ? now : { width: bounds.width, height: bounds.height }))
      }
      style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }}
    >
      <View testID={`${testID}:keys`} onWindowKeyDown={submenuKeys(rows, keys, submenu, onClose)} style={KEYS_VIEW} />
      <View
        // Tab moves into the menu and stays there while it is open; Esc closes it.
        {...keys.layer}
        style={{ position: "absolute", left: at.x, top: at.y }}
        onLayout={(bounds) => setWidth((now) => (now === bounds.width ? now : bounds.width))}
      >
        <MenuKeysContext.Provider value={keys}>
          <MenuList
            items={items}
            onChoose={onClose}
            testID={testID}
            minWidth={widest === undefined ? minWidth : Math.min(minWidth, widest)}
            {...(widest !== undefined ? { maxWidth: widest } : {})}
            {...(height < full ? { maxHeight: height } : {})}
            open={submenu.open}
            onRowHover={(row, over) => submenu.hoverRow(row, childOf(rows, row) !== null, over)}
            onSubmenu={(row) => submenu.openNow(row)}
          />
        </MenuKeysContext.Provider>
      </View>
      <SubmenuCard parent={{ x: at.x, y: at.y, width: drawn }} parentRows={rows} submenu={submenu} room={room} testID={testID} onChoose={onClose} />
    </View>
  );
}
