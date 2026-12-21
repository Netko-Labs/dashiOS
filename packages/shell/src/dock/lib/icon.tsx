/**
 * One icon in the Dock and the thin divider between its groups: the tile (IC-1) on the Dock's glass, one still
 * picture whether its app runs or not (D1410), an app's count and its download (DK-3, badges.ts), the mark under it (AN-2: a dot while it
 * runs, long for the app in front, pink when a window asks), and the pointer, hover and right-click it reports
 * (view.tsx decides what those do). No light lies behind it (D1390): held, or with files dragged over it, it is the
 * kit's one press. Magnified (DK-6) it is drawn bigger and lifted; its box grows with it, so the row widens and a press
 * lands on the icon drawn under the pointer. Its picture is drawn once at the magnified peak's size and scaled by the
 * GPU at every size in between, so growing never asks for another file (D1414).
 */

import { CLEAR, GLASS, KEYCAP, Keycap, pill, pressInset, SPACE, TYPE, useColors, usePressWeight, useSolidTwin, WEIGHT } from "@dashios/ui";

import { type Bounds, type DropInfo, type PointerInfo, Text, useWindowGlass, View } from "@mirinjs/metal";
import { useRef, useState } from "react";
import { AppIcon } from "../../shared/apps/index.ts";
import { DOCK } from "../../theme.ts";
import type { Badge } from "../badges.ts";
import { AT_REST as KEY_AT_REST, type KeyState, keyMark } from "./key-state.ts";
import { AT_REST, type Magnified, magnifiedSize, pictureSide } from "./magnify.ts";

const SETTLED = { offset: 0, opacity: 1 } as const;

/** A key whose every window is minimized: the glyph at 55 %, its dot alone (AN-2). */
export const MINIMIZED = 0.55;

/** The one size every Dock icon's picture is drawn at: the magnified peak's (D1414). */
const PICTURE_SIDE = pictureSide(DOCK.icon);

/** The divider between the Dock's groups. */
export function Divider() {
  const colors = useColors();
  return (
    <View
      style={{
        width: 1,
        height: DOCK.icon - 4,
        marginTop: SPACE.xxs,
        marginLeft: SPACE.xxs,
        marginRight: SPACE.xxs,
        backgroundColor: colors.separator,
      }}
    />
  );
}

/** A drop's phases: the files arriving over the icon (it looks pressed while they are), leaving it, or let go on it. */
function dropped(event: DropInfo, onDrop: (paths: readonly string[]) => void, setOver: (over: boolean) => void): void {
  setOver(event.phase === "enter" || event.phase === "over");
  if (event.phase === "drop") onDrop(event.paths);
}

/** A Dock icon is a button named by its app (a minimized window's title after it), for screen readers and agents. */
const asButton = (label: string, onPress: () => void) => ({ accessibilityRole: "button" as const, accessibilityLabel: label, onPress });

export interface DockIconProps {
  label: string;
  icon: string;
  running: boolean;
  /** What its mark says (AN-2): the window in front, a window that asks, every window minimized. */
  state?: KeyState;
  opacity?: number;
  onPress: () => void;
  /** The pointer's phases on the icon, with the icon's center. */
  onPointer?: (event: PointerInfo, centerX: number) => void;
  /** A right-click, with the icon's center. */
  onMenu?: (centerX: number) => void;
  /** Where the icon was laid out (on the Dock's surface). */
  onTile?: (bounds: Bounds) => void;
  /** Its part of the Dock's entrance (slide.tsx `iconRise`): below its place, and how opaque. */
  rise?: { offset: number; opacity: number };
  /** Its magnification (magnify.ts): drawn bigger and lifted. */
  magnified?: Magnified;
  /** What its app says on it: a count, a download's progress. */
  badge?: Badge | undefined;
  /** The pointer came onto it (with its bounds) or left it. */
  onHover?: (hovered: boolean, bounds?: Bounds) => void;
  /** Files dropped on it (the Trash); while they are dragged over it, it looks pressed. */
  onDrop?: (paths: readonly string[]) => void;
  /** ❖ is held: the key that presses it from anywhere ("⌥❖1"), on a raised keycap above its tile (D1134, D1222). */
  keys?: string;
  testID: string;
}

/**
 * A slot's key while ❖ is held (D1222): a raised keycap hung above the tile, the side that faces the screen's middle
 * (the Dock sits at its foot), its foot 4 over the tile's top, so the icon stays in sight; as far past its sides as it
 * needs. The Dock's surface keeps room above its panel for a magnified icon and its label (view.tsx DOCK_HEADROOM).
 */
const SLOT_KEY = { up: KEYCAP.height + SPACE.xs, reach: SPACE.m } as const;

export function DockIcon({
  label,
  icon,
  running,
  state = KEY_AT_REST,
  opacity = 1,
  onPress,
  onPointer,
  onMenu,
  onTile,
  rise = SETTLED,
  magnified = AT_REST,
  badge,
  onHover,
  onDrop,
  keys,
  testID,
}: DockIconProps) {
  const colors = useColors();
  // On the Dock's glass the tile is its Dock twin, its milk over the Dock's; where glass is off, its solid twin.
  const host = useWindowGlass().available ? "dock" : "solid";
  const mark = keyMark(state, "dock");
  const size = magnifiedSize(DOCK.icon, magnified);
  // One press (M3, D1193): held, or with files dragged over it, the picture is 94 % of itself, and springs back.
  const [held, setHeld] = useState(false);
  const [over, setOver] = useState(false);
  const inset = pressInset(usePressWeight(held || over), size);
  // Events carry the icon's bounds when they can; the last layout stands in for the rest.
  const laid = useRef<Bounds | null>(null);
  const centerOf = (bounds?: Bounds) => {
    const box = bounds ?? laid.current;
    return box ? box.x + box.width / 2 : 0;
  };
  return (
    <View
      style={{ flexDirection: "column", alignItems: "center", gap: SPACE.xxs }}
      onLayout={(bounds) => {
        laid.current = bounds;
        onTile?.(bounds);
      }}
      {...asButton(label, onPress)}
      onPointer={(event) => {
        setHeld(event.phase !== "up");
        onPointer?.(event, centerOf(event.bounds));
      }}
      onContextMenu={onMenu && (() => onMenu(centerOf()))}
      {...(onHover ? { onHoverChange: onHover } : {})}
      {...(onDrop ? { onDrop: (event: DropInfo) => dropped(event, onDrop, setOver) } : {})}
      testID={testID}
    >
      {/* The entrance moves the picture, not the icon's box: the minimize animation aims at the box. */}
      <View style={{ width: size, height: size, marginTop: DOCK.icon - size, position: "relative", top: rise.offset - magnified.lift, opacity: rise.opacity }}>
        <View style={{ marginLeft: inset, marginTop: inset }}>
          <AppIcon
            source={icon}
            pictureSize={PICTURE_SIDE}
            restSize={DOCK.icon}
            host={host}
            style={{ width: size - 2 * inset, height: size - 2 * inset, opacity: state.minimized ? MINIMIZED * opacity : opacity }}
          />
        </View>
        {badge?.progress !== undefined ? <DownloadBar progress={badge.progress} testID={`${testID}-download`} /> : null}
        {badge?.count ? <CountMark count={badge.count} testID={`${testID}-count`} /> : null}
        {keys !== undefined && <SlotKey keys={keys} testID={testID} />}
      </View>
      <View
        {...(mark.pink ? { testID: `${testID}-attention` } : {})}
        style={{
          width: running || mark.pink ? mark.width : DOCK.dot,
          height: DOCK.dot,
          borderRadius: DOCK.dot / 2,
          backgroundColor: mark.pink ? colors.attentionMark : running ? colors.dot : CLEAR,
        }}
      />
    </View>
  );
}

/** A slot's key while ❖ is held (UI-20): a raised keycap above the tile. */
function SlotKey({ keys, testID }: { keys: string; testID: string }) {
  return (
    <View testID={`${testID}-key`} style={{ position: "absolute", left: -SLOT_KEY.reach, right: -SLOT_KEY.reach, top: -SLOT_KEY.up, alignItems: "center" }}>
      <Keycap keys={keys} tone="raised" />
    </View>
  );
}

/** A count (DK-3): the accent under white (by night its deep tone), past the icon's top right corner; "99+" past 99. */
function CountMark({ count, testID }: { count: number; testID: string }) {
  const colors = useColors();
  const ring = useSolidTwin("thin");
  const { height, padding, offset, ring: ringWidth } = GLASS.dock.badge;
  return (
    <View
      testID={testID}
      style={{
        position: "absolute",
        top: -offset,
        right: -offset,
        minWidth: height + 2 * ringWidth,
        height: height + 2 * ringWidth,
        paddingHorizontal: padding,
        borderRadius: pill(height + 2 * ringWidth),
        borderWidth: ringWidth,
        borderColor: ring,
        backgroundColor: colors.primary,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text style={{ fontSize: TYPE.caption.size, lineHeight: height, fontWeight: WEIGHT.bold, color: colors.onPrimary }}>{countWords(count)}</Text>
    </View>
  );
}

/** A count as the badge says it: the number, "99+" past 99. */
export const countWords = (count: number): string => (count > 99 ? "99+" : String(Math.floor(count)));

/** A download's progress (DK-3): a bar of the accent (its ink by day, its Dark tone by night) on a paper plate across the icon's foot. */
function DownloadBar({ progress, testID }: { progress: number; testID: string }) {
  const colors = useColors();
  const plate = useSolidTwin("paper");
  const { height, inset, bottom, border } = GLASS.dock.download;
  const inner = height - 2 * border;
  return (
    <View
      testID={testID}
      accessibilityRole="status"
      accessibilityLabel={`Downloading, ${Math.round(progress * 100)}%`}
      style={{
        position: "absolute",
        left: inset,
        right: inset,
        bottom,
        height,
        padding: border,
        borderRadius: pill(height),
        backgroundColor: plate,
        borderWidth: GLASS.hairline.width,
        borderColor: colors.separator,
      }}
    >
      <View style={{ width: `${Math.round(progress * 100)}%`, height: inner, borderRadius: pill(inner), backgroundColor: colors.accentInk }} />
    </View>
  );
}
