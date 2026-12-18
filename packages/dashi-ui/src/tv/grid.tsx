/**
 * A grid of tiles on an app's page (docs/tv/design.md, "Apps"): a picture over a name, five across, the ring on one.
 * Two rows show; the rest come as the ring reaches an edge. The app keeps where the ring is (`gridMove`).
 */

import { Text, View } from "@mirinjs/metal";
import { type ReactNode, useRef } from "react";
import { CLEAR, loginColors, OPACITY, useType, WEIGHT } from "../theme/index.ts";
import { gridWindow } from "./lib/grid-move.ts";
import { GRID } from "./lib/measures.ts";
import { Ring } from "./lib/ring.tsx";
import { useTv } from "./lib/unit.tsx";
import type { TvGridProps, TvGridTile } from "./types.ts";

const COLORS = loginColors("dark");

export function TvGrid({ tiles, at, onPress }: TvGridProps): ReactNode {
  const { tv } = useTv();
  // Where the window stood, so it moves only when the ring leaves it.
  const stood = useRef(0);
  const first = gridWindow(stood.current, at ?? 0, tiles.length, GRID.columns, GRID.rows);
  stood.current = first;
  const rows = Array.from({ length: GRID.rows }, (_, row) => (first + row) * GRID.columns).filter((start) => start < tiles.length);
  return (
    <View testID="tv-grid" style={{ flexDirection: "column", gap: tv.grid.gap }}>
      {rows.map((start) => (
        <View key={start} style={{ flexDirection: "row", gap: tv.grid.gap }}>
          {tiles.slice(start, start + GRID.columns).map((tile, offset) => (
            <Tile key={tile.id} tile={tile} lit={at === start + offset} onPress={() => onPress(start + offset)} />
          ))}
        </View>
      ))}
    </View>
  );
}

function Tile({ tile, lit, onPress }: { tile: TvGridTile; lit: boolean; onPress: () => void }): ReactNode {
  const type = useType();
  const { tv } = useTv();
  const { width, picture, pad, radius } = tv.grid;
  return (
    <View
      testID={`tv-tile-${tile.id}`}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={tile.name}
      accessibilityState={{ selected: lit }}
      style={{
        width,
        padding: pad,
        borderRadius: radius,
        flexDirection: "column",
        alignItems: "center",
        gap: pad,
        backgroundColor: lit ? COLORS.button : CLEAR,
      }}
    >
      <View style={{ width: picture, height: picture, alignItems: "center", justifyContent: "center", opacity: tile.faint ? OPACITY.half : 1 }}>
        {tile.picture(picture)}
      </View>
      {/* Two lines, whatever the name: every row is as tall as the next. What a name can't fit is cut. */}
      <View style={{ height: GRID.lines * type.body.line, alignSelf: "stretch", overflow: "hidden" }}>
        <Text
          style={{
            fontSize: type.body.size,
            lineHeight: type.body.line,
            fontWeight: lit ? WEIGHT.semibold : WEIGHT.regular,
            color: lit ? COLORS.ink : COLORS.muted,
            textAlign: "center",
          }}
        >
          {tile.fit ? tile.fit((width - pad - pad) / type.body.size, GRID.lines) : tile.name}
        </Text>
      </View>
      {lit ? <Ring radius={radius} colors={COLORS} /> : null}
    </View>
  );
}
