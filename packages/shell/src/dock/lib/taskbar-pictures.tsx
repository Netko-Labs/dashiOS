/**
 * The taskbar's hover pictures (design.html AN-5; the taskbar round's `thumbs.js`; pictures-model.ts says when):
 * over a key, a panel of regular glass holding a card for each of its app's windows: the app's tile, the window's
 * title, ✕ while the card is pointed at, and the window itself, drawn live by the compositor in the card's picture
 * (`window-thumbnails`, D1033). A press on a card brings its window forward; ✕ closes it; resting on a card peeks at
 * it (`peek`): that window alone, the others glass.
 */

import { CLOSE, Frosted, GlyphButton, RADIUS, SHADOW, SPACE, TYPE, useColors, WEIGHT } from "@dashios/ui";
import { type Bounds, Text, View } from "@mirinjs/metal";
import { useState } from "react";
import { AppIcon } from "../../shared/apps/index.ts";
import { TASKBAR } from "../../theme.ts";
import type { PictureWindow } from "../types.ts";
import { PICTURES_HEIGHT, type PicturesLaid } from "./pictures-model.ts";

const P = TASKBAR.pictures;

export interface PicturesPanelProps {
  /** The app's icon (its tile on each card's head). */
  icon: string;
  appName: string;
  windows: readonly PictureWindow[];
  laid: PicturesLaid;
  /** The panel's top on the taskbar's surface. */
  top: number;
  onInside(inside: boolean): void;
  /** The pointer rests on a card's window (null: on none). */
  onPoint(window: number | null): void;
  onPick(window: number): void;
  onClose(window: number): void;
  /** Where a card's picture lies on the surface, once laid out; null when it goes. */
  onPicture(window: number, bounds: Bounds | null): void;
}

interface CardProps {
  window: PictureWindow;
  icon: string;
  appName: string;
  width: number;
  pointed: boolean;
  onHover(hovered: boolean): void;
  onPick(): void;
  onClose(): void;
  onPicture(bounds: Bounds): void;
}

/** One window's card: its head (the tile, the title, ✕ while pointed at) over its live picture. */
function Card({ window, icon, appName, width, pointed, onHover, onPick, onClose, onPicture }: CardProps) {
  const colors = useColors();
  // A window named by its place says the app once, then the place (D1101): "Files · Documents".
  const placed = window.title !== "" && window.title !== appName;
  return (
    <View
      testID={`taskbar-picture-${window.id}`}
      // A window to pick, as a launcher row is (CO-9's rows): a press brings it forward.
      accessibilityRole="option"
      accessibilityLabel={window.title}
      onPress={onPick}
      onHoverChange={onHover}
      style={{
        width,
        flexDirection: "column",
        gap: P.headGap,
        paddingLeft: P.cardPad,
        paddingRight: P.cardPad,
        paddingBottom: P.cardPad,
        borderRadius: RADIUS.panelRow,
        // The one pointed at lifts on a wash; nothing is chosen, so it is never the accent (CO-2).
        ...(pointed ? { backgroundColor: colors.hover } : {}),
      }}
    >
      <View style={{ height: P.head, flexDirection: "row", alignItems: "center", gap: SPACE.s }}>
        <AppIcon source={icon} style={{ width: P.tile, height: P.tile }} />
        <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "baseline" }}>
          {placed && <Text style={{ fontSize: TYPE.secondary.size, color: colors.textMuted }}>{`${appName} · `}</Text>}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontSize: TYPE.secondary.size, fontWeight: placed ? WEIGHT.semibold : WEIGHT.regular, color: colors.text }}>
              {window.title}
            </Text>
          </View>
        </View>
        {pointed ? <GlyphButton glyph={CLOSE} label="Close" filled size="regular" onPress={onClose} testID={`taskbar-picture-${window.id}-close`} /> : null}
      </View>
      {/* The compositor draws the window here, live, as large as fits (window-thumbnails). */}
      <View testID={`taskbar-picture-${window.id}-live`} onLayout={onPicture} style={{ height: P.picture }} />
    </View>
  );
}

export function PicturesPanel({ icon, appName, windows, laid, top, onInside, onPoint, onPick, onClose, onPicture }: PicturesPanelProps) {
  const [pointed, setPointed] = useState<number | null>(null);
  const hover = (window: number) => (hovered: boolean) => {
    setPointed((now) => (hovered ? window : now === window ? null : now));
    onPoint(hovered ? window : null);
  };
  return (
    <Frosted
      level="regular"
      testID="taskbar-pictures"
      accessibilityRole="listbox"
      accessibilityLabel={`${appName}'s windows`}
      onHoverChange={onInside}
      style={{
        position: "absolute",
        left: laid.x,
        top,
        width: laid.width,
        height: PICTURES_HEIGHT,
        flexDirection: "row",
        gap: P.gap,
        padding: P.pad,
        borderRadius: RADIUS.panelList,
        shadow: SHADOW.xl,
      }}
    >
      {windows.map((window) => (
        <Card
          key={window.id}
          window={window}
          icon={icon}
          appName={appName}
          width={laid.card}
          pointed={pointed === window.id}
          onHover={hover(window.id)}
          onPick={() => onPick(window.id)}
          onClose={() => onClose(window.id)}
          onPicture={(bounds) => onPicture(window.id, bounds)}
        />
      ))}
    </Frosted>
  );
}
