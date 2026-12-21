/**
 * Glance, the dim idle lock (LK-3, D849; decisions.md D992): the rest layout on true black, whatever the mode,
 * the date and the clock in white at 60 % with no glass, the next event as one figure line under the clock
 * (its words as the lock keeps them: "Busy · in 49 min"), and the counts (the notifications, the song) as the
 * foot's line. Everything moves a few points each minute so no pixel burns in; a press wakes the lock as it was,
 * and a key reaches and types as it does at rest.
 */

import { figureSize, LOCK_SCREEN, ON_COLOUR, TRUE_BLACK, TYPE, WEIGHT } from "@dashios/ui";
import { Text, View } from "@mirinjs/metal";
import { clockLineTop, restPlaces } from "./layout.ts";

/** The burn-in nudge: where the content sits this minute, a few points from its place, round a small square. */
export function glanceNudge(now: number): { x: number; y: number } {
  const step = Math.floor(now / 60_000) % 8;
  const ring = [
    [0, 0],
    [4, 2],
    [8, 0],
    [6, 5],
    [2, 8],
    [-3, 6],
    [-6, 2],
    [-3, -3],
  ];
  const [x, y] = ring[step] ?? [0, 0];
  return { x: x ?? 0, y: y ?? 0 };
}

export interface GlanceProps {
  width: number;
  height: number;
  now: number;
  day: string;
  time: string;
  display: boolean;
  /** The next event as one figure line ("10:30", "Busy · in 49 min"), or none. */
  next: { figure: string; words: string } | null;
  /** The foot's line: the counts ("2 notifications · Slow Tide"), or none. */
  counts: string | null;
  onWake: () => void;
}

export function Glance({ width, height, now, day, time, display, next, counts, onWake }: GlanceProps) {
  const places = restPlaces(height);
  const nudge = glanceNudge(now);
  const size = figureSize(places.clock.height);
  const face = display ? { fontFamily: "display" as const } : {};
  const row = (top: number) => ({ position: "absolute" as const, left: nudge.x, width, top: top + nudge.y, alignItems: "center" as const });
  return (
    <View testID="glance" onPress={onWake} style={{ position: "absolute", left: 0, top: 0, width, height, backgroundColor: TRUE_BLACK.ground }}>
      <View style={{ position: "absolute", left: 0, top: 0, width, height, opacity: LOCK_SCREEN.glance.ink }}>
        <View style={row(places.date)}>
          <Text style={{ fontSize: TYPE.panel.title.size, lineHeight: TYPE.panel.title.line, fontWeight: WEIGHT.semibold, color: ON_COLOUR }}>{day}</Text>
        </View>
        <View testID="glance-clock" style={row(clockLineTop(places.clock))}>
          <Text style={{ fontSize: size, lineHeight: size, fontWeight: WEIGHT.display.light, color: ON_COLOUR, ...face }}>{time}</Text>
        </View>
        {next ? (
          <View testID="glance-next" style={row(places.clock.top + places.clock.height + LOCK_SCREEN.rest.dateAbove)}>
            <Text style={{ fontSize: TYPE.figure.size, lineHeight: TYPE.figure.line, color: ON_COLOUR, ...face }}>{`${next.figure}  ${next.words}`}</Text>
          </View>
        ) : null}
        {counts ? (
          <View testID="glance-counts" style={row(places.face)}>
            <Text style={{ fontSize: TYPE.heading.size, lineHeight: TYPE.heading.line, color: ON_COLOUR }}>{counts}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}
