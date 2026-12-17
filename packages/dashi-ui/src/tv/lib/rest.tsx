/**
 * At rest: the print sharp, and over its quiet side the date, a clock to read from the kitchen, the home and how to
 * begin. Everything here only tells.
 */

import { Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { figureSize } from "../../sign-in/clock.tsx";
import { type LoginColors, useType, WEIGHT } from "../../theme/index.ts";
import type { TvTile } from "../types.ts";
import { driftAt } from "./measures.ts";
import { Glances } from "./tiles.tsx";
import { useTv } from "./unit.tsx";

export interface RestProps {
  day: string;
  time: string;
  display: boolean;
  tiles: readonly TvTile[];
  /** How to begin, when there is something to say. */
  prompt: string;
  colors: LoginColors;
}

/** The minutes of a formatted time ("9:41", "21:41"): when the words move. */
const minuteOf = (time: string): number => Number(/:(\d\d)/.exec(time)?.[1] ?? 0);

export function Rest({ day, time, display, tiles, prompt, colors }: RestProps): ReactNode {
  const type = useType();
  const { tv, space } = useTv();
  const size = figureSize(tv.clock);
  const drift = driftAt(minuteOf(time));
  return (
    <View
      testID="tv-rest"
      style={{ position: "absolute", left: tv.safe.x + drift.x, bottom: tv.safe.y - drift.y, flexDirection: "column", alignItems: "flex-start" }}
    >
      <Text style={{ fontSize: type.title.size, lineHeight: type.title.line, fontWeight: WEIGHT.semibold, color: colors.ink }}>{day}</Text>
      <Text
        style={{
          fontSize: size,
          lineHeight: size,
          fontWeight: display ? WEIGHT.display.light : WEIGHT.regular,
          color: colors.ink,
          ...(display ? { fontFamily: "display" } : {}),
        }}
      >
        {time}
      </Text>
      <Glances tiles={tiles} colors={colors} />
      {prompt ? (
        <View style={{ marginTop: space.page }}>
          <Text style={{ fontSize: type.heading.size, lineHeight: type.heading.line, color: colors.ink }}>{prompt}</Text>
        </View>
      ) : null}
    </View>
  );
}
