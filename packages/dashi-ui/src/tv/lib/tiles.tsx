/**
 * The home's tiles: a round mark, the name and how it is. One that is on has its mark lit in its kind's colour, so a
 * glance from the door finds the light left on. One that can't be worked from here has no ground: it only tells.
 */

import { Svg, Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { BULB, CLOUD, DOOR, GAUGE, LOCK, MOVEMENT, PLUG, SCENE, THERMOMETER } from "../../glyphs.ts";
import { CLEAR, type LoginColors, ON_COLOUR, pill, type RistrettoName, toneOf, useType, WEIGHT } from "../../theme/index.ts";
import type { TvTile, TvTileKind } from "../types.ts";
import { SHOWN } from "./measures.ts";
import { Ring } from "./ring.tsx";
import { useTv } from "./unit.tsx";

const LOOKS: Readonly<Record<TvTileKind, { glyph: string; lit: RistrettoName }>> = {
  light: { glyph: BULB, lit: "yellow" },
  plug: { glyph: PLUG, lit: "green" },
  scene: { glyph: SCENE, lit: "mauve" },
  climate: { glyph: THERMOMETER, lit: "peach" },
  weather: { glyph: CLOUD, lit: "sky" },
  door: { glyph: DOOR, lit: "maroon" },
  lock: { glyph: LOCK, lit: "maroon" },
  motion: { glyph: MOVEMENT, lit: "teal" },
  sensor: { glyph: GAUGE, lit: "blue" },
};

export interface TilesProps {
  tiles: readonly TvTile[];
  /** The first of this row (0): the home has two. */
  first?: number;
  /** The one with the ring. */
  at: number | null;
  colors: LoginColors;
  onPress: (index: number) => void;
}

export function Tiles({ tiles, first = 0, at, colors, onPress }: TilesProps): ReactNode {
  const { tv } = useTv();
  if (tiles.length <= first) return null;
  return (
    <View testID={first === 0 ? "tv-home" : "tv-home-more"} style={{ flexDirection: "row", gap: tv.tile.gap }}>
      {tiles.slice(first, first + SHOWN.tiles).map((tile, offset) => (
        <Tile
          key={tile.id}
          tile={tile}
          lit={at === first + offset}
          ground={tile.acts ? colors.button : CLEAR}
          colors={colors}
          onPress={tile.acts ? () => onPress(first + offset) : undefined}
        />
      ))}
    </View>
  );
}

/** At rest the tiles only tell: the first few with something to say, each on a wash of its own over the sharp print. */
export function Glances({ tiles, colors }: Pick<TilesProps, "tiles" | "colors">): ReactNode {
  const { tv } = useTv();
  const telling = tiles.filter((tile) => tile.kind !== "scene").slice(0, SHOWN.glances);
  if (telling.length === 0) return null;
  return (
    <View testID="tv-glances" style={{ flexDirection: "row", gap: tv.tile.gap }}>
      {telling.map((tile) => (
        <Tile key={tile.id} tile={{ ...tile, acts: false }} lit={false} ground={colors.ground} colors={colors} onPress={undefined} />
      ))}
    </View>
  );
}

interface TileProps {
  tile: TvTile;
  lit: boolean;
  ground: string;
  colors: LoginColors;
  onPress: (() => void) | undefined;
}

function Tile({ tile, lit, ground, colors, onPress }: TileProps): ReactNode {
  const type = useType();
  const { tv, space, tall } = useTv();
  const look = LOOKS[tile.kind];
  return (
    <View
      testID={`tv-tile-${tile.id}`}
      accessibilityRole={tile.acts ? "button" : "text"}
      accessibilityLabel={`${tile.name}, ${tile.words}`}
      accessibilityState={{ selected: lit }}
      {...(onPress ? { onPress } : {})}
      style={{
        width: tv.tile.width,
        height: tall(tv.tile.height),
        paddingHorizontal: space.inset,
        borderRadius: tv.tile.radius,
        flexDirection: "row",
        alignItems: "center",
        gap: space.gap,
        backgroundColor: ground,
      }}
    >
      <View
        style={{
          width: tv.tile.disc,
          height: tv.tile.disc,
          borderRadius: pill(tv.tile.disc),
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: tile.on ? toneOf(look.lit, true).knob : colors.button,
        }}
      >
        <Svg markup={look.glyph} size={tv.tile.glyph} color={tile.on ? ON_COLOUR : colors.muted} />
      </View>
      <View style={{ flex: 1, flexDirection: "column" }}>
        <Text numberOfLines={1} style={{ fontSize: type.body.size, lineHeight: type.body.line, fontWeight: WEIGHT.semibold, color: colors.ink }}>
          {tile.name}
        </Text>
        <Text numberOfLines={1} style={{ fontSize: type.body.size, lineHeight: type.body.line, color: colors.muted }}>
          {tile.words}
        </Text>
      </View>
      {lit ? <Ring radius={tv.tile.radius} colors={colors} /> : null}
    </View>
  );
}
