/**
 * The clock as ink (LK-4, decisions.md D984): the date (Inter SemiBold 13) over the time, its figures
 * `height` points tall in the words' colour, centred. The lock's clock shrinks into it as the person
 * reaches (161 → 40 on the laptop), the login screen and every screen not signing in show it at 40. Inter
 * Display only where the host draws it (`display`). Metal can't stretch type, so the figures keep Inter's
 * own proportions (the frames draw them 1.3 times tall, D984); `figureSize` turns a height into a size.
 */

import { Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { LOCK_SCREEN, TYPE, WEIGHT } from "../theme/index.ts";

const { figure, figureTop } = LOCK_SCREEN.rest;

/** The font size whose figures stand `height` points tall. */
export const figureSize = (height: number): number => height / figure;

/** How far under a line's top (the line as tall as the font is big) its figures start. */
export const figureInset = (height: number): number => figureSize(height) * figureTop;

export interface InkClockProps {
  /** The day as the host's formatter writes it ("Tuesday, December 1"). */
  day: string;
  /** The time ("9:41", "21:41"). */
  time: string;
  /** The figures' height in points. */
  height: number;
  color: string;
  display: boolean;
  testID?: string;
}

export function InkClock({ day, time, height, color, display, testID = "lock-ink-clock" }: InkClockProps): ReactNode {
  const size = figureSize(height);
  return (
    <View testID={testID} style={{ flexDirection: "column", alignItems: "center", gap: LOCK_SCREEN.reach.dateGap }}>
      <Text style={{ fontSize: TYPE.body.size, lineHeight: TYPE.body.line, fontWeight: WEIGHT.semibold, color }}>{day}</Text>
      <Text style={{ fontSize: size, lineHeight: size, color, ...(display ? { fontFamily: "display" } : {}) }}>{time}</Text>
    </View>
  );
}

/** Where the ink clock's view starts so its figures' top is `top` points down: the date's line and gap above them. */
export const inkClockTop = (top: number, height: number = LOCK_SCREEN.reach.clock): number =>
  top - TYPE.body.line - LOCK_SCREEN.reach.dateGap - figureInset(height);
