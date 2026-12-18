/**
 * One menu row and one menu separator, drawn the same in every menu: a
 * window's (`MenuList`, `PopupMenu`, a pop-up button's) and the menu bar's,
 * the Dock's and a status item's (the shell's dropdown). The measures are
 * `MENU`'s (menu-place.ts, docs/design.html "Menu"): a 26 row at radius 7,
 * 9 in at each side (the Mochi frames', D1005); a right-click menu's rows
 * lead with a 15 glyph in a 16 column in the sub (white on the accent when
 * lit), and a row without one keeps the column, so all labels share one edge; in a menu with a tick, every row keeps the tick's 12
 * column and 6 after it, so all labels share one edge; the shortcut keeps
 * at least 24 from its label and sits on the row's right edge, muted, its
 * key in a 14 column so the modifiers above and below end on one edge; a
 * row may say a detail there instead, in the same muted ink ("until 11:05
 * AM", Keep Awake's); a submenu's row has ▸ there instead (12, in the
 * shortcut's ink); a separator is a hairline 9 in, with 5 above and below.
 */

import { Image, Svg, Text, View } from "@mirinjs/metal";
import { createContext, type ReactNode, useContext } from "react";
import { CHECK, SUBMENU } from "./glyphs.ts";
import type { RowKeys } from "./menu-keys.ts";
import { MENU } from "./menu-place.ts";
import { Shortcut } from "./shortcut.tsx";
import { CLEAR, lightColors, useColors, useTextScale } from "./theme/index.ts";

/** How a lit row is drawn: its fill, the words on it, and its shortcut's ink. */
export interface MenuHighlight {
  fill: string;
  ink: string;
  keysInk: string;
}

/**
 * Menus inside it light their rows with this instead of the accent under `onAccent`:
 * Settings and Control Center give their own "on" and its words, so a menu
 * opened from a row of pills lights in the chosen pill's colour (docs/design.html
 * CO-9). Portals keep it: a menu in the window's layer still reads it.
 */
export const MenuHighlightContext = createContext<MenuHighlight | null>(null);

/**
 * How a row's `icon` is drawn at `size`: an app's icon as the Dock and the launcher draw it, squircle and all
 * (the shell's `AppIcon`, which reads Dashi's `.dashicon` files). The kit can't read them, so a window gives its
 * own (apps/kit/run.tsx); without one the row draws the file as a picture.
 */
export const MenuIcons = createContext<((path: string, size: number) => ReactNode) | null>(null);

/** The lit row's look: the surface's (`MenuHighlightContext`), else the accent under its own words (`onAccent`). */
export function menuHighlight(own: MenuHighlight | null, selection: string, onAccent = lightColors.onAccent): MenuHighlight {
  return own ?? { fill: selection, ink: onAccent, keysInk: `${onAccent}cc` };
}

export interface MenuRowProps {
  label: string;
  testID: string;
  /** The shortcut, only shown ("⇧❖Z"), drawn by `Shortcut` (fonts lack ❖). */
  keys?: string;
  /** Words at the row's right, in the shortcut's place and ink ("until 11:05 AM"); a row has one or the other. */
  detail?: string;
  /** The menu keeps a tick column: some row in it can be ticked. */
  ticks: boolean;
  /** A glyph before the label (a right-click menu's, D1005), in the sub; `null` keeps the column for a row without one. */
  glyph?: string | null;
  /** The glyph's own colour, lit or not (a calendar's dot); without it, the sub, white when lit. */
  glyphColor?: string;
  /** A picture in the glyph's column, as it is, at 16 (an app's icon): a file's path. */
  icon?: string;
  /** It opens a child menu: ▸ at its right, in the shortcut's place. */
  submenu?: boolean;
  checked?: boolean;
  disabled?: boolean;
  /** Under the pointer or the arrow keys: the accent under white (or the surface's `MenuHighlightContext`). */
  lit: boolean;
  /** It destroys (Move to Trash): its words in red's ink at rest, white on the accent when lit, like any row. */
  destructive?: boolean;
  /** Tab can reach it (a window's menu; the menu bar's take the keys themselves). */
  focusable?: boolean;
  /** The row's height: a menu's 26 (`MENU.row`), or a page that is a menu's list at its own pitch (Keep Awake's in Control Center, 34). */
  height?: number;
  onHoverChange?: (over: boolean) => void;
  onPress?: () => void;
}

export function MenuRow(props: MenuRowProps) {
  return <MenuRowView {...props} />;
}

/** A row's Tab stop, and the pointer and the keyboard over it: its menu's `RowKeys` when the menu takes the keyboard. */
function rowFocus(rowKeys: RowKeys | undefined, focusable: boolean, onHoverChange: ((over: boolean) => void) | undefined) {
  if (!rowKeys) return { focusable, ...(onHoverChange ? { onHoverChange } : {}) };
  const { handle, onHoverChange: hover, ...keys } = rowKeys;
  return { ...keys, focusable: focusable && keys.focusable, ref: handle, ...(focusable ? { onHoverChange: hover } : {}) };
}

/**
 * A row as `MenuRow` draws it, and, in a menu that takes the keyboard, with its `RowKeys` (menu-keys.ts): the lit
 * row is where the keyboard is, so such a row draws no ring of its own.
 */
export function MenuRowView({
  label,
  testID,
  keys,
  detail,
  ticks,
  glyph,
  glyphColor,
  icon,
  submenu = false,
  checked,
  disabled = false,
  lit,
  destructive = false,
  focusable = false,
  height = MENU.row,
  onHoverChange,
  onPress,
  rowKeys,
}: MenuRowProps & { rowKeys?: RowKeys }) {
  const colors = useColors();
  const look = menuHighlight(useContext(MenuHighlightContext), colors.selection, colors.onAccent);
  const shown = lit && !disabled;
  const ink = disabled ? colors.textDisabled : shown ? look.ink : destructive ? colors.error : colors.text;
  const keysInk = disabled ? colors.textDisabled : shown ? look.keysInk : colors.textMuted;
  // Text size reaches menus (TY-3): a row's words and its height grow together.
  const { type, at } = useTextScale();
  return (
    <View
      testID={testID}
      {...rowFocus(rowKeys, focusable && !disabled, disabled ? undefined : onHoverChange)}
      accessibilityRole="menuitem"
      accessibilityState={{ disabled, selected: shown, ...(checked === undefined ? {} : { checked }) }}
      {...(onPress ? { onPress } : {})}
      style={{
        height: at(height),
        // In a menu too tall for the window the rows scroll, never squeeze.
        flexShrink: 0,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: MENU.keysGap,
        paddingHorizontal: MENU.inset,
        borderRadius: MENU.rowRadius,
        backgroundColor: shown ? look.fill : CLEAR,
        focusRingColor: rowKeys ? CLEAR : colors.focusRing,
      }}
    >
      {/* The label gives way (an ellipsis) at the menu's widest; the shortcut never leaves the row. */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: MENU.tickGap, flexShrink: 1, minWidth: 0 }}>
        {ticks && (
          <View testID={`${testID}:tick`} style={{ width: MENU.tick, flexShrink: 0, alignItems: "center" }}>
            {checked === true && <Svg markup={CHECK} size={MENU.tick} color={ink} />}
          </View>
        )}
        <RowGlyph
          testID={testID}
          glyph={glyph}
          glyphColor={glyphColor}
          icon={icon}
          ink={disabled ? colors.textDisabled : shown ? look.ink : colors.textMuted}
        />
        <View style={{ flexShrink: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ fontSize: type.body.size, color: ink }}>
            {label}
          </Text>
        </View>
      </View>
      <RowEnd testID={testID} submenu={submenu} keys={keys} detail={detail} ink={keysInk} size={type.body.size} />
    </View>
  );
}

/** The glyph's column: an app's icon, a glyph in its own colour or the row's (`ink`), or an empty column; none at all without either. */
function RowGlyph({
  testID,
  glyph,
  glyphColor,
  icon,
  ink,
}: {
  testID: string;
  glyph: string | null | undefined;
  glyphColor: string | undefined;
  icon: string | undefined;
  ink: string;
}) {
  const drawIcon = useContext(MenuIcons);
  if (glyph === undefined && icon === undefined) return null;
  return (
    <View testID={`${testID}:glyph`} style={{ width: MENU.glyph, flexShrink: 0, alignItems: "center" }}>
      {icon !== undefined ? (
        drawIcon ? (
          drawIcon(icon, MENU.glyph)
        ) : (
          <Image source={icon} resizeMode="contain" style={{ width: MENU.glyph, height: MENU.glyph }} />
        )
      ) : (
        typeof glyph === "string" && <Svg markup={glyph} size={MENU.glyphSize} color={glyphColor ?? ink} />
      )}
    </View>
  );
}

/** The row's right end: ▸ for a submenu, else the shortcut, else a detail, in `ink`. */
function RowEnd({
  testID,
  submenu,
  keys,
  detail,
  ink,
  size,
}: {
  testID: string;
  submenu: boolean;
  keys: string | undefined;
  detail: string | undefined;
  ink: string;
  size: number;
}) {
  if (submenu)
    return (
      <View testID={`${testID}:submenu`} style={{ flexShrink: 0 }}>
        <Svg markup={SUBMENU} size={MENU.submenuMark} color={ink} />
      </View>
    );
  if (keys !== undefined)
    return (
      <View style={{ flexShrink: 0 }}>
        <Shortcut keys={keys} size={12} color={ink} keyColumn={MENU.keyColumn} />
      </View>
    );
  if (detail === undefined) return null;
  return (
    <View testID={`${testID}:detail`} style={{ flexShrink: 0 }}>
      <Text numberOfLines={1} style={{ fontSize: size, color: ink }}>
        {detail}
      </Text>
    </View>
  );
}

/** The line between two groups of rows: a hairline 9 in, 5 above and below (11 in all). */
export function MenuLine() {
  const colors = useColors();
  return (
    <View style={{ height: MENU.separator, flexShrink: 0, justifyContent: "center", paddingHorizontal: MENU.inset }}>
      <View style={{ height: 1, backgroundColor: colors.separator }} />
    </View>
  );
}
