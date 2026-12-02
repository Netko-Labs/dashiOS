/**
 * Settings › Lock screen's picture of the lock (lock2/widgets' `settings.png`; decisions.md D993): the wallpaper
 * the lock shows (the person's, or Dashi's default with Show on the lock screen off, WP-3), in the mode's look,
 * with the lock laid out on it as the lock lays it out, the date, the clock, the weather beside it,
 * the cards above you and you, at the size of a card's picture (PREVIEW). Words are the lock's (the text colour
 * by day, white by night); the clock is mauve's tone here, the lock gathers the wallpaper's own colour.
 */

import { LOCK_SCREEN, loginColors, RADIUS, RISTRETTO, TYPE, useDark } from "@dashi/ui";
import { Image, Text, View } from "@mirinjs/metal";
import { LOCK_WIDGET_NAMES, type LockWidget } from "../../../lock/settings.ts";
import { lockChoice, type WallpaperChoice, wallpaperSource } from "../../../wallpaper/index.ts";

/** The picture's size, in points: the laptop's 1097 × 686 at a quarter. */
export const PREVIEW = { width: 274, height: 172 } as const;

/** The laptop's screen height, in points: the lock's frames are drawn on it. */
const LAPTOP = 686;
const scale = PREVIEW.height / LAPTOP;
const { rest } = LOCK_SCREEN;

export function LockPreview({
  wallpaper,
  widgets,
  day,
  time,
}: {
  wallpaper: WallpaperChoice;
  widgets: { weather: boolean; cards: readonly LockWidget[] };
  day: string;
  time: string;
}) {
  const dark = useDark();
  const mode = dark ? "dark" : "light";
  const still = wallpaperSource(lockChoice(wallpaper), dark);
  const colors = loginColors(mode);
  const clock = Math.round(rest.clockShare * LAPTOP) * scale;
  const card = { width: rest.card.width * scale, height: rest.card.height * scale };
  // The cards' row as the lock puts it: above you (the face, the name, the line) and the foot.
  const you = rest.face + rest.nameGap + TYPE.heading.line + rest.lineGap + TYPE.body.line;
  const cardsTop = PREVIEW.height - (rest.foot + you + rest.cardsAbove + rest.card.height) * scale;
  const row = widgets.cards.length * card.width + Math.max(0, widgets.cards.length - 1) * rest.cardGap * scale;
  return (
    <View
      testID="lock-preview"
      accessibilityLabel={`The lock: ${[widgets.weather ? "the weather" : null, ...widgets.cards.map((kind) => LOCK_WIDGET_NAMES[kind])].filter(Boolean).join(", ") || "no widgets"}`}
      style={{ width: PREVIEW.width, height: PREVIEW.height, borderRadius: RADIUS.card, overflow: "hidden" }}
    >
      {"image" in still ? <Image source={still.image} resizeMode="cover" style={{ width: PREVIEW.width, height: PREVIEW.height }} /> : null}
      <View style={{ position: "absolute", left: 0, right: 0, top: rest.clockTop * PREVIEW.height - TYPE.caption.line, alignItems: "center" }}>
        <Text style={{ fontSize: TYPE.caption.size, color: colors.ink }}>{day}</Text>
        <Text style={{ fontSize: clock / rest.figure, lineHeight: clock / rest.figure, color: RISTRETTO.mauve[mode], fontFamily: "display" }}>{time}</Text>
      </View>
      {widgets.cards.map((kind, index) => (
        <View
          key={kind}
          style={{
            position: "absolute",
            left: (PREVIEW.width - row) / 2 + index * (card.width + rest.cardGap * scale),
            top: cardsTop,
            width: card.width,
            height: card.height,
            borderRadius: RADIUS.check,
            backgroundColor: colors.field,
          }}
        />
      ))}
    </View>
  );
}
