/**
 * A sidebar row as System Settings draws it: an optional glyph tile, the
 * label, an optional count at the end, and an optional accessory (a row's
 * own action: an eject, a check, a More button); the chosen row takes the
 * one selection look (selection.tsx): a wash and a bar by day, the deep tone by night. A sidebar's row is a place,
 * not a pick from a list: it wears no tick (CO-9, decisions.md D1220).
 *
 * In the rail (LA-5), a sidebar folded to 56 when the content would get less
 * than its least, the row is its glyph centred in a 32 row, named by a
 * tooltip "‹Name› — ‹count›"; its accessory shows only in the full sidebar.
 */

import { Svg, Text, View } from "@mirinjs/metal";
import { type ReactNode, useContext } from "react";
import { ChosenBar, rowLook, targetRing } from "./selection.tsx";
import { RADIUS, SPACE, useColors, useTextScale, WEIGHT, WindowFocusContext } from "./theme/index.ts";
import { TILE_SIZE, Tile } from "./tile.tsx";
import { useTooltip } from "./tooltip.tsx";

export interface SidebarItemProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  testID: string;
  /** A glyph on a tile of this color (Settings' panes). */
  tile?: { glyph: string; tint: string };
  /** A bare glyph: the accent's ink while the window has focus, sub without it; on the chosen row its words' colour (a Files-style list, CO-2). */
  glyph?: string;
  /**
   * The bare glyph centred in a tile's width (22), for a list that mixes
   * glyph rows with tile rows (Packages' places over its categories), so
   * every label starts at one edge.
   */
  tileColumn?: boolean;
  /** Quiet text at the end: a count. */
  badge?: string;
  /** A tighter row (28 high), for a list that must fit a window (Settings' eighteen panes). */
  compact?: boolean;
  /** The rail (LA-5): the glyph alone, centred, its name in a tooltip. */
  rail?: boolean;
  /** The row's own action at its end, in the full sidebar only (a focusable control of its own). */
  accessory?: ReactNode;
  /** Its right-click menu is open: it wears the menu's target ring (`targetRing`, D1795), chosen or not. */
  target?: boolean;
}

/** A sidebar row's height (LA-1); a compact one is 28. Apps that draw their own rows (Files' places, Notes' New folder) take it too. */
export const SIDEBAR_ROW_HEIGHT = 32;
const COMPACT_ROW_HEIGHT = 28;
/**
 * The rail's width (LA-5): the window controls' (the compositor's 76, D1463), so all three sit on the rail's glass
 * and none straddles its edge; and a row's gap and inset.
 */
export const SIDEBAR = { rail: 76, gap: 9, inset: SPACE.m, glyph: 16 } as const;

/** A rail row's tooltip: its name, and its count after " — ". */
export const railTip = (label: string, badge?: string): string => (badge ? `${label} — ${badge}` : label);

export function SidebarItem({ label, selected, onPress, testID, tile, glyph, tileColumn, badge, compact, rail, accessory, target = false }: SidebarItemProps) {
  const colors = useColors();
  const look = rowLook(colors, selected);
  const ring = targetRing(colors, target);
  // The accent paints a focused window's sidebar glyphs (CO-2, the Files frames); without focus they are the sub.
  const focused = useContext(WindowFocusContext);
  const glyphInk = selected ? look.glyph : focused ? colors.accentInk : colors.textMuted;
  // Text size reaches the sidebar (TY-3): its words, its glyphs and its rows grow together.
  const { type, at } = useTextScale();
  const height = at(compact === true ? COMPACT_ROW_HEIGHT : SIDEBAR_ROW_HEIGHT);
  const glyphSize = at(SIDEBAR.glyph);
  const tip = useTooltip(rail ? railTip(label, badge) : undefined);
  const mark = tile ? (
    <Tile glyph={tile.glyph} tint={tile.tint} />
  ) : glyph !== undefined ? (
    tileColumn === true && !rail ? (
      <View style={{ width: TILE_SIZE, flexShrink: 0, alignItems: "center" }}>
        <Svg markup={glyph} size={glyphSize} color={glyphInk} />
      </View>
    ) : (
      <Svg markup={glyph} size={glyphSize} color={glyphInk} />
    )
  ) : null;
  return (
    <View
      testID={testID}
      focusable
      accessibilityRole="tab"
      accessibilityLabel={railTip(label, badge)}
      accessibilityState={{ selected }}
      onPress={() => {
        tip.hide();
        onPress();
      }}
      onHoverChange={tip.onHoverChange}
      focusRingShown={ring.shown}
      style={{
        height,
        flexShrink: 0,
        position: "relative",
        flexDirection: "row",
        alignItems: "center",
        ...(rail ? { justifyContent: "center" } : {}),
        gap: SIDEBAR.gap,
        paddingHorizontal: SIDEBAR.inset,
        borderRadius: RADIUS.control,
        backgroundColor: look.ground,
        hoverBackgroundColor: look.hover,
        focusRingColor: ring.color,
      }}
    >
      {/* The chosen row is the selection look (CO-9); a glyph is onSelection on it, the accent's ink at rest (CO-2). */}
      {selected && !rail && <ChosenBar testID={`${testID}:bar`} />}
      {mark}
      {!rail && (
        // The count is smaller than the name: the two share a baseline (centered boxes left the count high).
        <View testID={`${testID}:words`} style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "baseline", gap: SIDEBAR.gap }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontSize: type.body.size, fontWeight: selected ? WEIGHT.semibold : WEIGHT.regular, color: look.ink }}>
              {label}
            </Text>
          </View>
          {badge !== undefined && <Text style={{ fontSize: type.secondary.size, color: look.quiet }}>{badge}</Text>}
        </View>
      )}
      {!rail && accessory !== undefined && (
        <View testID={`${testID}:accessory`} style={{ flexShrink: 0, flexDirection: "row", alignItems: "center" }}>
          {accessory}
        </View>
      )}
      {tip.node}
    </View>
  );
}
