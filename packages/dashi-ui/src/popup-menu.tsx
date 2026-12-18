/**
 * A popup menu's entries and its card of rows, drawn inside the window over
 * everything like a sheet (sheet.tsx). open-menu.tsx places one at a point;
 * an open menu takes the keyboard on metal-ui's layer and roving focus
 * (menu-keys.ts). A row with `items` is a submenu's (submenu.tsx).
 */

import { ScrollView, View } from "@mirinjs/metal";
import { createContext, type ReactNode, useContext, useState } from "react";
import type { MenuKeys, RowKeys } from "./menu-keys.ts";
import { MENU } from "./menu-place.ts";
import { MenuLine, MenuRowView } from "./menu-row.tsx";
import { SHADOW, useColors, useSurface } from "./theme/index.ts";

/**
 * What a row says at its right: a shortcut, or a detail in the shortcut's place and ink (a disabled Remove…'s
 * "Part of Dashi", D1757), never both.
 */
type MenuRowEnd =
  | {
      /** The shortcut, only shown, drawn by the shell's Shortcut (never typed into text: fonts lack ❖): "⌃C". */
      keys?: string;
      detail?: undefined;
    }
  | {
      /** Words at the row's right, in the shortcut's place and ink: why a row is off ("Part of Dashi"). */
      detail?: string;
      keys?: undefined;
    };

/** What every row of a menu may say, a command's or a submenu's. */
type MenuItemLook = MenuRowEnd & {
  type?: "item";
  label: string;
  disabled?: boolean;
  /** A tick before it (a view option that is on); `false` keeps the room for one. */
  checked?: boolean;
  /** It destroys (Move to Trash): red's ink at rest, white on the accent when lit (design.html "What the frames paint"). */
  destructive?: boolean;
  /** A glyph before the label, as a right-click menu's rows have in the frames (D1005); the menu keeps its column. */
  glyph?: string;
  /** The glyph's own colour, lit or not (Calendar's dot for each calendar); without it, the sub, white when lit. */
  glyphColor?: string;
  /** An app's icon in the glyph's column, as the Dock draws it, at 16 (Open With's, `MenuIcons`): its icon's path. */
  icon?: string;
};

/** A row that does something when chosen. */
export type MenuCommand = MenuItemLook & {
  onPress: () => void;
  items?: undefined;
};

/**
 * A submenu's row: ▸ at its right, no action of its own. Its child opens beside it on hover after
 * `SUBMENU_DELAY_MS`, on a click, → or Return, and closes on ← or Esc (submenu.tsx). One level: a child's
 * rows are commands.
 */
export type MenuSubmenu = MenuItemLook & {
  items: readonly (MenuCommand | MenuSeparator)[];
  onPress?: undefined;
};

export type MenuItem = MenuCommand | MenuSubmenu;

/** Whether a row opens a child instead of doing something. */
export const isSubmenu = (item: MenuItem): item is MenuSubmenu => item.items !== undefined;

/** The keys a row of an open menu takes, by its place (menu-keys.ts); none in a menu shown as it is (or a submenu's child). */
export const MenuKeysContext = createContext<MenuKeys | null>(null);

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

/** What a row says beside its label: its glyph (the column kept when another row has one), tick, ▸ and ink. */
const rowLook = (item: MenuItem, glyphs: boolean) => ({
  ...(glyphs ? { glyph: item.glyph ?? null } : {}),
  ...(item.glyphColor !== undefined ? { glyphColor: item.glyphColor } : {}),
  ...(item.icon !== undefined ? { icon: item.icon } : {}),
  ...(isSubmenu(item) ? { submenu: true } : {}),
  ...(item.checked !== undefined ? { checked: item.checked } : {}),
  ...(item.disabled ? { disabled: true } : {}),
  ...(item.destructive ? { destructive: true } : {}),
});

/** A press on a row: a submenu's opens its child; any other closes the menu, then does its own (unless disabled). */
function pressRow(item: MenuItem, open: () => void, onChoose: (() => void) | undefined): void {
  if (isSubmenu(item)) {
    if (!item.disabled) open();
    return;
  }
  onChoose?.();
  if (!item.disabled) item.onPress();
}

/** A row's keys that also tell `more` when the pointer comes or goes. */
const alsoHover = (keys: RowKeys, more: (over: boolean) => void): RowKeys => ({
  ...keys,
  onHoverChange: (over) => {
    keys.onHoverChange(over);
    more(over);
  },
});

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
  open = null,
  onRowHover,
  onSubmenu,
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
  /** The submenu row whose child is open, by its place among the drawn rows: it stays lit. */
  open?: number | null;
  /** The pointer came onto a row or left it (a submenu's child opens on a rest; submenu.tsx). */
  onRowHover?: (row: number, over: boolean) => void;
  /** A submenu row was pressed: its child opens now. */
  onSubmenu?: (row: number) => void;
}) {
  const rows = tidyEntries(items);
  const ticks = rows.some((row) => !isSeparator(row) && row.checked !== undefined);
  const glyphs = rows.some((row) => !isSeparator(row) && (row.glyph !== undefined || row.icon !== undefined));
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
        {...(item.detail !== undefined ? { detail: item.detail } : {})}
        ticks={ticks}
        {...rowLook(item, glyphs)}
        lit={index === hovered || index === open}
        focusable
        onHoverChange={(over) => {
          setHovered((now) => (over ? index : now === index ? null : now));
          onRowHover?.(index, over);
        }}
        {...(keys ? { rowKeys: alsoHover(keys.row(index), (over) => onRowHover?.(index, over)) } : {})}
        onPress={() => pressRow(item, () => onSubmenu?.(index), onChoose)}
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
export function MenuCard({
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
