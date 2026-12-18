/**
 * A popup menu, drawn inside the window over everything like a sheet (sheet.tsx):
 * its entries, the card of rows, and the popup that places one at a point. An
 * open menu takes the keyboard on metal-ui's layer and roving focus (menu-keys.ts).
 */

import { ScrollView, View } from "@mirinjs/metal";
import type { FocusTarget } from "@mirinjs/metal-ui/behaviors";
import { createContext, type ReactNode, useContext, useState } from "react";
import { type MenuKeys, useMenuKeys } from "./menu-keys.ts";
import { hungHeight, MENU, type MenuRowKind, menuFits, menuHeight, menuMaxWidth, placeMenu, type Size } from "./menu-place.ts";
import { MenuLine, MenuRowView } from "./menu-row.tsx";
import { SHADOW, useColors, useSurface, useTextSize } from "./theme/index.ts";

export interface MenuItem {
  type?: "item";
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** The shortcut, only shown, drawn by the shell's Shortcut (never typed into text: fonts lack ❖): "⌃C". */
  keys?: string;
  /** A tick before it (a view option that is on); `false` keeps the room for one. */
  checked?: boolean;
  /** It destroys (Move to Trash): red's ink at rest, white on the accent when lit (design.html "What the frames paint"). */
  destructive?: boolean;
  /** A glyph before the label, as a right-click menu's rows have in the frames (D1005); the menu keeps its column. */
  glyph?: string;
}

/** The keys a row of an open menu takes, by its place (menu-keys.ts); none in a menu shown as it is. */
const MenuKeysContext = createContext<MenuKeys | null>(null);

/** The line between two groups of a menu's items (PA-9). */
export interface MenuSeparator {
  type: "separator";
}

export const MENU_SEPARATOR: MenuSeparator = { type: "separator" };

/** A right press on the menu itself stays there: it neither closes it nor opens another. */
const keepsRightPress = (): void => {};

/** A row of a menu: an item, or a separator. */
export type MenuEntry = MenuItem | MenuSeparator;

export const isSeparator = (entry: MenuEntry): entry is MenuSeparator => entry.type === "separator";

/** The rows as drawn: no separator first, last, or twice in a row, so a menu built from optional groups needs no care. */
export function tidyEntries(entries: readonly MenuEntry[]): MenuEntry[] {
  const kept = entries.filter((entry, index) => !isSeparator(entry) || (index > 0 && !isSeparator(entries[index - 1] as MenuEntry)));
  while (kept.length > 0 && isSeparator(kept[0] as MenuEntry)) kept.shift();
  while (kept.length > 0 && isSeparator(kept.at(-1) as MenuEntry)) kept.pop();
  return kept;
}

/**
 * A menu's card: its rows, separators between groups, the row under the
 * pointer in kombu. `PopupMenu` places one at a point; the gallery shows
 * one as it is.
 */
export function MenuList({
  items,
  onChoose,
  testID = "menu",
  minWidth = MENU.minWidth,
  maxWidth,
  lit,
  onLit,
  maxHeight,
}: {
  items: readonly MenuEntry[];
  /** A row was pressed (before its own `onPress`): a popup closes. */
  onChoose?: () => void;
  testID?: string;
  minWidth?: number;
  /** At most this wide, edge included: a longer label ends in an ellipsis (a folder's long name). */
  maxWidth?: number;
  /** The row drawn in kombu, by its place among the drawn rows, when the owner moves it with keys too (`PopupMenu`). */
  lit?: number | null;
  onLit?: (row: number | null) => void;
  /** At most this tall, padding and edge included: the rows scroll inside (`PopupMenu`, in a window shorter than the menu). */
  maxHeight?: number;
}) {
  const rows = tidyEntries(items);
  const ticks = rows.some((row) => !isSeparator(row) && row.checked !== undefined);
  const glyphs = rows.some((row) => !isSeparator(row) && row.glyph !== undefined);
  // In an open menu its rows take the keyboard (menu-keys.ts); shown as it is, the pointer lights them.
  const keys = useContext(MenuKeysContext);
  const [ownLit, setOwnLit] = useState<number | null>(null);
  const hovered = keys ? keys.lit : lit === undefined ? ownLit : lit;
  const setHovered = (next: (now: number | null) => number | null): void => {
    const row = next(hovered);
    if (row === hovered) return;
    if (lit === undefined) setOwnLit(row);
    onLit?.(row);
  };
  // The rows of an open menu never reorder, so a row's place is its key.
  const list = rows.map((item, index) =>
    isSeparator(item) ? (
      <MenuLine key={index} />
    ) : (
      <MenuRowView
        key={index}
        testID={`${testID}:${item.label}`}
        label={item.label}
        {...(item.keys !== undefined ? { keys: item.keys } : {})}
        ticks={ticks}
        {...(glyphs ? { glyph: item.glyph ?? null } : {})}
        {...(item.checked !== undefined ? { checked: item.checked } : {})}
        {...(item.disabled ? { disabled: true } : {})}
        {...(item.destructive ? { destructive: true } : {})}
        lit={index === hovered}
        focusable
        onHoverChange={(over) => setHovered((now) => (over ? index : now === index ? null : now))}
        {...(keys ? { rowKeys: keys.row(index) } : {})}
        onPress={() => {
          onChoose?.();
          if (!item.disabled) item.onPress();
        }}
      />
    ),
  );
  return (
    <MenuCard testID={testID} minWidth={minWidth} maxWidth={maxWidth} maxHeight={maxHeight}>
      {list}
    </MenuCard>
  );
}

/** The card a menu's rows sit in; with a `maxHeight`, the rows scroll inside it. */
function MenuCard({
  testID,
  minWidth,
  maxWidth,
  maxHeight,
  children,
}: {
  testID: string;
  minWidth: number;
  maxWidth: number | undefined;
  maxHeight: number | undefined;
  children: ReactNode;
}) {
  const colors = useColors();
  const surface = useSurface();
  return (
    <View
      occlude
      testID={testID}
      onContextMenu={keepsRightPress}
      // ↑ and ↓ move between its items, Return picks one.
      focusGroup
      accessibilityRole="menu"
      style={{
        minWidth,
        ...(maxWidth !== undefined ? { maxWidth } : {}),
        ...(maxHeight !== undefined ? { height: maxHeight } : {}),
        flexDirection: "column",
        borderRadius: MENU.radius,
        // Solid: a menu in a window is one layer over the work, and nothing blurs what is under it (the line's 40 pt digits read through glass).
        backgroundColor: surface.card,
        borderWidth: MENU.edge,
        borderColor: colors.menuEdge,
        shadow: SHADOW.xl,
      }}
    >
      <View
        style={{
          ...(maxHeight !== undefined ? { flex: 1, minHeight: 0 } : {}),
          flexDirection: "column",
          padding: MENU.padding,
          borderRadius: MENU.radius - MENU.edge,
          backgroundColor: colors.menu,
        }}
      >
        {maxHeight === undefined ? (
          children
        ) : (
          <ScrollView testID={`${testID}:rows`} style={{ flex: 1, flexDirection: "column" }}>
            {children}
          </ScrollView>
        )}
      </View>
    </View>
  );
}

/**
 * A menu at a point (a right-click, a pop-up button): a click on a row or
 * anywhere else closes it, and so does Esc. It stays inside the window,
 * flipped to the other side of the point when it would run off, or (with
 * `flip` false) slid back in (PA-9, menu-place.ts); one taller than the
 * window is as tall as the window allows, and its rows scroll; one wider
 * than the window is as wide as it allows, its labels ending in an
 * ellipsis. With
 * `anchor` "end", `x` is where its right edge goes (a menu hung from a
 * toolbar's "…" at the window's right), at the width it is drawn, and it
 * keeps under the button, its rows scrolling, while four rows fit there.
 */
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
      if (row === undefined || isSeparator(row) || row.disabled) return;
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
      <View testID={`${testID}:keys`} onWindowKeyDown={keys.onWindowKey} style={KEYS_VIEW} />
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
          />
        </MenuKeysContext.Provider>
      </View>
    </View>
  );
}
