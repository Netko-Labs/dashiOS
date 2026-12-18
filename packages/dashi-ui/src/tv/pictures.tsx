/**
 * Pictures on an app's page on a TV (docs/tv/design.md, "Apps"; decisions.md D1720): tiles a picture fills, five
 * across, the ring on one. Named, each has its name and a line about it under it (an album and how many it holds) and
 * two rows show; bare, the pictures stand alone and three rows show. The rest come as the ring reaches an edge
 * (`gridMove`, `gridWindow`); only the rows that show are drawn, so a long album asks for few pictures at once.
 */

import { Text, View } from "@mirinjs/metal";
import { type ReactNode, useRef } from "react";
import { ProgressBar } from "../progress.tsx";
import { loginColors, useType, WEIGHT } from "../theme/index.ts";
import { gridWindow } from "./lib/grid-move.ts";
import { PICTURES } from "./lib/measures.ts";
import { Ring } from "./lib/ring.tsx";
import { useTv } from "./lib/unit.tsx";
import type { TvPicturesProps, TvPictureTile } from "./media-types.ts";

const COLORS = loginColors("dark");

export function TvPictures({ tiles, named = false, at, onPress }: TvPicturesProps): ReactNode {
  const { tv } = useTv();
  const shown = named ? PICTURES.named : PICTURES.bare;
  // Where the window stood, so it moves only when the ring leaves it.
  const stood = useRef(0);
  const first = gridWindow(stood.current, at ?? 0, tiles.length, PICTURES.columns, shown);
  stood.current = first;
  const rows = Array.from({ length: shown }, (_, row) => (first + row) * PICTURES.columns).filter((start) => start < tiles.length);
  return (
    <View testID="tv-pictures" style={{ flexDirection: "column", gap: tv.pictures.gap }}>
      {rows.map((start) => (
        <View key={start} style={{ flexDirection: "row", gap: tv.pictures.gap }}>
          {tiles.slice(start, start + PICTURES.columns).map((tile, offset) => (
            <Tile key={tile.id} tile={tile} named={named} lit={at === start + offset} onPress={() => onPress(start + offset)} />
          ))}
        </View>
      ))}
    </View>
  );
}

function Tile({ tile, named, lit, onPress }: { tile: TvPictureTile; named: boolean; lit: boolean; onPress: () => void }): ReactNode {
  const type = useType();
  const { tv } = useTv();
  const { width, height, radius, pad } = tv.pictures;
  const words = { fontSize: type.body.size, lineHeight: type.body.line };
  return (
    <View
      testID={`tv-picture-${tile.id}`}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={tile.note ? `${tile.name}, ${tile.note}` : tile.name}
      accessibilityState={{ selected: lit }}
      style={{ width, flexDirection: "column", gap: pad }}
    >
      <View style={{ width, height, borderRadius: radius, backgroundColor: COLORS.button }}>
        {tile.picture({ width, height, radius })}
        {tile.progress === undefined ? null : (
          <View testID={`tv-picture-progress-${tile.id}`} style={{ position: "absolute", left: pad, right: pad, bottom: pad, flexDirection: "row" }}>
            <ProgressBar value={tile.progress} size="mark" />
          </View>
        )}
        {lit ? <Ring radius={radius} colors={COLORS} /> : null}
      </View>
      {named ? (
        <View style={{ flexDirection: "column", paddingHorizontal: pad }}>
          <Text numberOfLines={1} style={{ ...words, fontWeight: lit ? WEIGHT.semibold : WEIGHT.regular, color: lit ? COLORS.ink : COLORS.muted }}>
            {tile.name}
          </Text>
          <Text numberOfLines={1} style={{ ...words, color: COLORS.muted }}>
            {tile.note ?? ""}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** In a tile whose picture can't be drawn, or isn't made yet: its name, so the tile is never a broken picture. */
export function TvPictureName({ name, width, height }: { name: string; width: number; height: number }): ReactNode {
  const type = useType();
  const { tv } = useTv();
  const pad = tv.pictures.pad + tv.pictures.pad;
  return (
    <View testID="tv-picture-name" style={{ width, height, padding: pad, alignItems: "center", justifyContent: "center" }}>
      {/* As many lines as fit a tile, whatever the name: what it can't fit is cut. */}
      <View style={{ maxHeight: PICTURES.lines * type.body.line, alignSelf: "stretch", overflow: "hidden" }}>
        <Text style={{ fontSize: type.body.size, lineHeight: type.body.line, color: COLORS.muted, textAlign: "center" }}>{name}</Text>
      </View>
    </View>
  );
}
