/**
 * The lock's widgets as drawn (LK-6, LK-9, CO-11; decisions.md D989, D990): a card along the foot, its label in
 * capitals beside its glyph in its colour, its figure in Inter Display, its line; the weather beside the clock;
 * the live card, a tile or the song's sleeve, a title, a line and its buttons. Words are the text colour by day
 * and white by night, never coloured; a colour shows only in a glyph, a bar, the playing dot and the ring of an
 * agent that needs you (attention's pink, LK-11). A press on a card is the host's (the password, then its app).
 */

import {
  GlassRoundButton,
  LiveCardFrame,
  LOCK_SCREEN,
  LockCardFrame,
  type LoginColors,
  ProgressBar,
  pill,
  RISTRETTO,
  RISTRETTO_GLASS,
  RISTRETTO_MODES,
  type RistrettoName,
  SPACE,
  TYPE,
  WEIGHT,
} from "@dashios/ui";
import { Image, Svg, Text, View } from "@mirinjs/metal";
import { glyph } from "../../shared/inks/index.ts";
import type { CardWords, WeatherWords } from "./cards.ts";
import type { LiveAct, LiveWords } from "./content.ts";

type Mode = "light" | "dark";

const { rest, live } = LOCK_SCREEN;

/** A colour's tone for a glyph or a line: its Light tone by day, its Dark tone by night (CO-11). */
const tone = (colour: RistrettoName, mode: Mode): string => RISTRETTO[colour][mode];

const display = (on: boolean) => (on ? { fontFamily: "display" as const } : {});

export function CardView({ words, colors, mode, face, onPress }: { words: CardWords; colors: LoginColors; mode: Mode; face: boolean; onPress: () => void }) {
  return (
    <LockCardFrame label={words.spoken} onPress={onPress} testID={`lock-card-${words.kind}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.s }}>
        <Svg markup={glyph(words.glyph)} size={rest.cardGlyph} color={tone(words.colour, mode)} />
        <Text numberOfLines={1} style={{ fontSize: TYPE.caption.size, lineHeight: TYPE.caption.line, fontWeight: WEIGHT.semibold, color: colors.ink }}>
          {words.label.toLocaleUpperCase()}
        </Text>
      </View>
      <Text numberOfLines={1} style={{ fontSize: TYPE.figure.size, lineHeight: TYPE.figure.size, color: colors.ink, ...display(face) }}>
        {words.figure}
      </Text>
      <Text numberOfLines={1} style={{ fontSize: TYPE.widget.body.size, lineHeight: TYPE.widget.body.line, color: colors.muted }}>
        {words.line}
      </Text>
    </LockCardFrame>
  );
}

/** The sky's glyph: the sun in yellow's ink by day and its Dark tone by night; cloud, rain and the rest in sub. */
const skyColour = (words: WeatherWords, colors: LoginColors, mode: Mode): string => (words.glyph === "sun" ? RISTRETTO.yellow.ink[mode] : colors.muted);

export function WeatherView({ words, colors, mode, face }: { words: WeatherWords; colors: LoginColors; mode: Mode; face: boolean }) {
  return (
    <View testID="lock-weather" accessibilityLabel={words.spoken} style={{ flexDirection: "column" }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.m }}>
        <Svg markup={glyph(words.glyph)} size={rest.weatherGlyph} color={skyColour(words, colors, mode)} />
        <Text style={{ fontSize: TYPE.figure.size, lineHeight: TYPE.figure.line, color: colors.ink, ...display(face) }}>{words.temperature}</Text>
      </View>
      <Text numberOfLines={1} style={{ fontSize: TYPE.widget.body.size, lineHeight: TYPE.widget.body.line, fontWeight: WEIGHT.semibold, color: colors.ink }}>
        {words.conditions}
      </Text>
      <Text numberOfLines={1} style={{ fontSize: TYPE.secondary.size, lineHeight: TYPE.secondary.line, color: colors.ink }}>
        {words.range}
      </Text>
    </View>
  );
}

/** The live card's tile: the song's sleeve, else its glyph on milk by day and smoke by night (an app's tile, IC-1). */
function Tile({ words, mode }: { words: LiveWords; mode: Mode }) {
  const tile = (
    <View
      style={{
        width: live.tile,
        height: live.tile,
        borderRadius: pill(live.tile) / 2,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: mode === "light" ? RISTRETTO_GLASS.milk : RISTRETTO_GLASS.smoke,
      }}
    >
      <Svg markup={glyph(words.glyph)} size={TYPE.title.size} color={tone(words.colour, mode)} />
    </View>
  );
  if (!words.art) return tile;
  return <Image source={words.art} resizeMode="cover" style={{ width: live.tile, height: live.tile, borderRadius: pill(live.tile) / 2 }} />;
}

export function LiveView({
  words,
  colors,
  mode,
  onPress,
  onAct,
}: {
  words: LiveWords;
  colors: LoginColors;
  mode: Mode;
  onPress: () => void;
  onAct: (act: LiveAct) => void;
}) {
  const ring = words.needs ? RISTRETTO_MODES[mode].attention.fill : null;
  return (
    <LiveCardFrame label={words.spoken} onPress={onPress} testID="lock-live" ring={ring} urgent={words.needs}>
      <Tile words={words} mode={mode} />
      <View style={{ flex: 1, flexDirection: "column", gap: SPACE.px }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.s }}>
          {words.playing ? <View style={{ width: SPACE.s, height: SPACE.s, borderRadius: pill(SPACE.s), backgroundColor: tone("pink", mode) }} /> : null}
          <Text numberOfLines={1} style={{ fontSize: TYPE.panel.name.size, lineHeight: TYPE.panel.name.line, fontWeight: WEIGHT.semibold, color: colors.ink }}>
            {words.title}
          </Text>
        </View>
        <Text numberOfLines={1} style={{ fontSize: TYPE.panel.body.size, lineHeight: TYPE.panel.body.line, color: colors.muted }}>
          {words.line}
        </Text>
        {words.progress === null ? null : <ProgressBar value={words.progress} tone="agent" label="Steps done" testID="lock-live-progress" />}
      </View>
      {words.buttons.map((button) => (
        <GlassRoundButton
          key={button.label}
          glyph={glyph(button.glyph)}
          label={button.label}
          onPress={() => onAct(button.act)}
          colors={colors}
          testID={`lock-live-${button.act.kind}`}
        />
      ))}
    </LiveCardFrame>
  );
}
