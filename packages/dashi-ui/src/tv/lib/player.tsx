/** What plays, on the home: its cover, what it is, and the three buttons for it. */

import { Svg, Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { NOTES, PAUSE, PLAY, SKIP_NEXT, SKIP_PREVIOUS } from "../../glyphs.ts";
import { Picture } from "../../picture.tsx";
import { type LoginColors, pill, useType, WEIGHT } from "../../theme/index.ts";
import type { TvPlayerAct, TvPlaying } from "../types.ts";
import { PLAYER_ACTS } from "./home-control.ts";
import { Ring } from "./ring.tsx";
import { useTv } from "./unit.tsx";

const lookOf = (act: TvPlayerAct, playing: boolean): { glyph: string; words: string } => {
  if (act === "previous") return { glyph: SKIP_PREVIOUS, words: "Previous" };
  if (act === "next") return { glyph: SKIP_NEXT, words: "Next" };
  return playing ? { glyph: PAUSE, words: "Pause" } : { glyph: PLAY, words: "Play" };
};

export interface PlayerProps {
  playing: TvPlaying;
  at: number | null;
  colors: LoginColors;
  onPress: (index: number) => void;
}

export function Player({ playing, at, colors, onPress }: PlayerProps): ReactNode {
  const type = useType();
  const { tv, space, tall } = useTv();
  const { height, art, disc, glyph } = tv.player;
  const cover = { width: art, height: art, borderRadius: space.gap } as const;
  const blank = (
    <View style={{ ...cover, alignItems: "center", justifyContent: "center", backgroundColor: colors.button }}>
      <Svg markup={NOTES} size={glyph} color={colors.ink} />
    </View>
  );
  return (
    <View
      testID="tv-player"
      style={{
        width: tv.row,
        height: tall(height),
        paddingHorizontal: tv.tile.gap,
        borderRadius: tv.tile.radius,
        flexDirection: "row",
        alignItems: "center",
        gap: tv.tile.gap,
        backgroundColor: colors.button,
      }}
    >
      {playing.art ? <Picture source={playing.art} resizeMode="cover" style={cover} fallback={blank} /> : blank}
      <View style={{ flex: 1, flexDirection: "column" }}>
        <Text numberOfLines={1} style={{ fontSize: type.heading.size, lineHeight: type.heading.line, fontWeight: WEIGHT.semibold, color: colors.ink }}>
          {playing.title}
        </Text>
        <Text numberOfLines={1} style={{ fontSize: type.body.size, lineHeight: type.body.line, color: colors.muted }}>
          {playing.by}
        </Text>
      </View>
      {PLAYER_ACTS.map((act, index) => {
        const look = lookOf(act, playing.playing);
        return (
          <View
            key={act}
            testID={`tv-player-${act}`}
            onPress={() => onPress(index)}
            accessibilityRole="button"
            accessibilityLabel={look.words}
            accessibilityState={{ selected: at === index }}
            style={{ width: disc, height: disc, borderRadius: pill(disc), alignItems: "center", justifyContent: "center", backgroundColor: colors.button }}
          >
            <Svg markup={look.glyph} size={glyph} color={colors.ink} />
            {at === index ? <Ring radius={pill(disc)} colors={colors} /> : null}
          </View>
        );
      })}
    </View>
  );
}
