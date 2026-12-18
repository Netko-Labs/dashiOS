/**
 * A list on an app's page on a TV (docs/tv/design.md, "Apps"; decisions.md D1719): rows of a name over a line about it,
 * each after a bar in its own colour (an event after its calendar's). With the ring it is walked, five rows showing
 * and the rest coming as the ring reaches an edge (`gridMove` with one column); without, it is only read, and its
 * last line says how many more there are.
 */

import { Text, View } from "@mirinjs/metal";
import { type ReactNode, useRef } from "react";
import { CLEAR, loginColors, pill, useType, WEIGHT } from "../theme/index.ts";
import { gridWindow } from "./lib/grid-move.ts";
import { LIST } from "./lib/measures.ts";
import { Ring } from "./lib/ring.tsx";
import { useTv } from "./lib/unit.tsx";
import type { TvListProps, TvListRow } from "./types.ts";

const COLORS = loginColors("dark");

export function TvList({ heading, rows, at, empty, more, onPress }: TvListProps): ReactNode {
  const type = useType();
  const { tv } = useTv();
  // Where the window stood, so it moves only when the ring leaves it.
  const stood = useRef(0);
  const first = at === null ? 0 : gridWindow(stood.current, at, rows.length, 1, LIST.shown);
  stood.current = first;
  // Read only, and longer than fits: the last line is for the rest.
  const rest = at === null && rows.length > LIST.shown ? rows.length - LIST.shown + 1 : 0;
  const words = { fontSize: type.body.size, lineHeight: type.body.line };
  return (
    <View testID="tv-list" style={{ flexDirection: "column", gap: tv.list.gap }}>
      {heading === undefined ? null : (
        <Text numberOfLines={1} style={{ ...words, fontWeight: WEIGHT.semibold, color: COLORS.ink }}>
          {heading}
        </Text>
      )}
      {rows.slice(first, first + LIST.shown - (rest > 0 ? 1 : 0)).map((row, offset) => (
        <Row key={row.id} row={row} lit={at === first + offset} onPress={() => onPress(first + offset)} />
      ))}
      {rest > 0 && more ? (
        <View testID="tv-list-more" style={{ paddingHorizontal: tv.list.pad + tv.list.pad }}>
          <Text style={{ ...words, color: COLORS.muted }}>{more(rest)}</Text>
        </View>
      ) : null}
      {rows.length === 0
        ? (empty ?? []).map((line) => (
            <Text key={line} style={{ ...words, color: COLORS.muted }}>
              {line}
            </Text>
          ))
        : null}
    </View>
  );
}

function Row({ row, lit, onPress }: { row: TvListRow; lit: boolean; onPress: () => void }): ReactNode {
  const type = useType();
  const { tv } = useTv();
  const { pad, bar, radius } = tv.list;
  const words = { fontSize: type.body.size, lineHeight: type.body.line };
  return (
    <View
      testID={`tv-row-${row.id}`}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${row.name}, ${row.about}`}
      accessibilityState={{ selected: lit }}
      style={{
        paddingVertical: pad,
        paddingHorizontal: pad + pad,
        borderRadius: radius,
        flexDirection: "row",
        alignItems: "stretch",
        gap: pad + pad,
        backgroundColor: lit ? COLORS.button : CLEAR,
      }}
    >
      <View style={{ width: bar, borderRadius: pill(bar), backgroundColor: row.mark ?? CLEAR }} />
      <View style={{ flex: 1, minWidth: 0, flexDirection: "column" }}>
        <Text numberOfLines={1} style={{ ...words, fontWeight: WEIGHT.semibold, color: COLORS.ink }}>
          {row.name}
        </Text>
        <Text numberOfLines={1} style={{ ...words, color: COLORS.muted }}>
          {row.about}
        </Text>
      </View>
      {lit ? <Ring radius={radius} colors={COLORS} /> : null}
    </View>
  );
}
