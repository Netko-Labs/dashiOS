/**
 * A month on an app's page on a TV (docs/tv/design.md, "Apps"; decisions.md D1719): its weeks under the weekdays'
 * letters, seven across, today on an ink disc, a dot under a day with something on it, the ring on the chosen day, and
 * beside the month what the app says about that day. The kit's own month (month-math.ts); the app keeps the day, and
 * moves it a day or a week at a time (`monthStep`).
 */

import { Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { dayKey, type GridDay, monthWeeks, sameDay, weekdayLetters } from "../month-math.ts";
import { CLEAR, loginColors, pill, useType, WEIGHT } from "../theme/index.ts";
import { Ring } from "./lib/ring.tsx";
import { useTv } from "./lib/unit.tsx";
import type { TvMonthProps } from "./types.ts";

const COLORS = loginColors("dark");

export function TvMonth({ year, month, today, chosen, firstWeekday = 0, locale, marked, onPress, children }: TvMonthProps): ReactNode {
  const type = useType();
  const { tv, space } = useTv();
  const { cell, gap } = tv.month;
  const full = new Intl.DateTimeFormat(locale, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  const weeks = monthWeeks(year, month, firstWeekday);
  const letters = weekdayLetters(firstWeekday, locale);
  return (
    <View testID="tv-month" style={{ flex: 1, flexDirection: "row", gap: space.xl }}>
      <View style={{ flexDirection: "column", gap }}>
        <View style={{ flexDirection: "row", gap }}>
          {letters.map((letter, at) => (
            // The letters repeat (S, T): a column is told by the weekday it stands for.
            <View key={(firstWeekday + at) % letters.length} style={{ width: cell.width, alignItems: "center" }}>
              <Text style={{ fontSize: type.body.size, lineHeight: type.body.line, fontWeight: WEIGHT.semibold, color: COLORS.muted }}>{letter}</Text>
            </View>
          ))}
        </View>
        {weeks.map((week) => (
          <View key={week[0] ? dayKey(week[0]) : ""} style={{ flexDirection: "row", gap }}>
            {week.map((day) => (
              <Cell
                key={dayKey(day)}
                day={day}
                today={sameDay(day, today)}
                lit={sameDay(day, chosen)}
                marked={marked?.has(dayKey(day)) ?? false}
                label={full.format(new Date(day.year, day.month, day.date))}
                onPress={() => onPress({ year: day.year, month: day.month, date: day.date })}
              />
            ))}
          </View>
        ))}
      </View>
      <View style={{ flex: 1, minWidth: 0, flexDirection: "column" }}>{children}</View>
    </View>
  );
}

interface CellProps {
  day: GridDay;
  today: boolean;
  lit: boolean;
  marked: boolean;
  label: string;
  onPress: () => void;
}

/** A day: its number, on an ink disc today; a day of the month before or after is muted, and the ring never rests there. */
function Cell({ day, today, lit, marked, label, onPress }: CellProps): ReactNode {
  const type = useType();
  const { tv, space } = useTv();
  const { cell, disc, dot, radius } = tv.month;
  const ink = day.inMonth ? COLORS.ink : COLORS.muted;
  return (
    <View
      testID={`tv-day-${dayKey(day)}`}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: lit }}
      style={{
        width: cell.width,
        height: cell.height,
        borderRadius: radius,
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: space.xxs,
        backgroundColor: lit ? COLORS.button : CLEAR,
      }}
    >
      <View
        {...(today ? { testID: "tv-today" } : {})}
        style={{
          width: disc,
          height: disc,
          borderRadius: pill(disc),
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: today ? COLORS.ink : CLEAR,
        }}
      >
        <Text
          style={{
            fontSize: type.field.size,
            lineHeight: type.field.line,
            fontWeight: today || lit ? WEIGHT.semibold : WEIGHT.regular,
            color: today ? COLORS.onInk : ink,
          }}
        >
          {String(day.date)}
        </Text>
      </View>
      <View
        {...(marked ? { testID: `tv-mark-${dayKey(day)}` } : {})}
        style={{ width: dot, height: dot, borderRadius: pill(dot), backgroundColor: marked ? ink : CLEAR }}
      />
      {lit ? <Ring radius={radius} colors={COLORS} /> : null}
    </View>
  );
}
