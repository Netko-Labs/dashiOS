/**
 * A button on the TV: a pill with a word or two, a glyph before them where it has one, as wide as a tile. A switch is
 * one that is filled while on.
 */

import { Svg, Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { type LoginColors, pill, useType, WEIGHT } from "../../theme/index.ts";
import { Ring } from "./ring.tsx";
import { useTv } from "./unit.tsx";

export interface TvButtonProps {
  testID: string;
  glyph?: string | undefined;
  words: string;
  /** A switch's state; undefined for what is not one. */
  on?: boolean | undefined;
  /** The ring is on it. */
  lit: boolean;
  colors: LoginColors;
  onPress: () => void;
}

export function TvButton({ testID, glyph, words, on, lit, colors, onPress }: TvButtonProps): ReactNode {
  const type = useType();
  const { tv, space, tall } = useTv();
  const height = tall(tv.system.height);
  const ink = on ? colors.onInk : colors.ink;
  return (
    <View
      testID={testID}
      onPress={onPress}
      accessibilityRole={on === undefined ? "button" : "switch"}
      accessibilityLabel={words}
      accessibilityState={{ selected: lit, ...(on === undefined ? {} : { checked: on }) }}
      style={{
        // As wide as a tile: the columns line up, and "Press again" doesn't move the others.
        width: tv.tile.width,
        height,
        borderRadius: pill(height),
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: space.m,
        backgroundColor: on ? colors.ink : colors.button,
      }}
    >
      {glyph === undefined ? null : <Svg markup={glyph} size={tv.system.glyph} color={ink} />}
      <Text style={{ fontSize: type.body.size, fontWeight: WEIGHT.semibold, color: ink }}>{words}</Text>
      {lit ? <Ring radius={pill(height)} colors={colors} /> : null}
    </View>
  );
}
