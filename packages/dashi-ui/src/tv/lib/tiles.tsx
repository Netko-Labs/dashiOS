/**
 * The home's tiles: a round mark, the name and how it is. One that is on has its mark lit in its kind's colour, so a
 * glance from the door finds the light left on. One that can't be worked from here has no ground: it only tells.
 */

import { Svg, Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { BULB, CLOUD, DOOR, GAUGE, LOCK, MOVEMENT, PLUG, SCENE, THERMOMETER } from "../../glyphs.ts";
import { CLEAR, type LoginColors, ON_COLOUR, pill, type RistrettoName, SPACE, scaled, toneOf, useTextSize, useType, WEIGHT } from "../../theme/index.ts";
import type { TvTile, TvTileKind } from "../types.ts";
import { TV } from "./measures.ts";
import { Ring } from "./ring.tsx";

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
  /** The one with the ring. */
  at: number | null;
  colors: LoginColors;
  onPress: (index: number) => void;
}

export function Tiles({ tiles, at, colors, onPress }: TilesProps): ReactNode {
  if (tiles.length === 0) return null;
  return (
    <View testID="tv-home" style={{ flexDirection: "row", gap: TV.tile.gap }}>
      {tiles.slice(0, TV.tile.shown).map((tile, index) => (
        <Tile
          key={tile.id}
          tile={tile}
          lit={at === index}
          ground={tile.acts ? colors.button : CLEAR}
          colors={colors}
          onPress={tile.acts ? () => onPress(index) : undefined}
        />
      ))}
    </View>
  );
}

/** At rest the tiles only tell: the first few with something to say, each on a wash of its own over the sharp print. */
export function Glances({ tiles, colors }: Pick<TilesProps, "tiles" | "colors">): ReactNode {
  const telling = tiles.filter((tile) => tile.kind !== "scene").slice(0, TV.tile.glances);
  if (telling.length === 0) return null;
  return (
    <View testID="tv-glances" style={{ flexDirection: "row", gap: TV.tile.gap }}>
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
  const size = useTextSize();
  const look = LOOKS[tile.kind];
  return (
    <View
      testID={`tv-tile-${tile.id}`}
      accessibilityRole={tile.acts ? "button" : "text"}
      accessibilityLabel={`${tile.name}, ${tile.words}`}
      accessibilityState={{ selected: lit }}
      {...(onPress ? { onPress } : {})}
      style={{
        width: TV.tile.width,
        height: scaled(TV.tile.height, size),
        paddingHorizontal: SPACE.inset,
        borderRadius: TV.tile.radius,
        flexDirection: "row",
        alignItems: "center",
        gap: SPACE.gap,
        backgroundColor: ground,
      }}
    >
      <View
        style={{
          width: TV.tile.disc,
          height: TV.tile.disc,
          borderRadius: pill(TV.tile.disc),
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: tile.on ? toneOf(look.lit, true).knob : colors.button,
        }}
      >
        <Svg markup={look.glyph} size={TV.tile.glyph} color={tile.on ? ON_COLOUR : colors.muted} />
      </View>
      <View style={{ flex: 1, flexDirection: "column" }}>
        <Text numberOfLines={1} style={{ fontSize: type.body.size, lineHeight: type.body.line, fontWeight: WEIGHT.semibold, color: colors.ink }}>
          {tile.name}
        </Text>
        <Text numberOfLines={1} style={{ fontSize: type.body.size, lineHeight: type.body.line, color: colors.muted }}>
          {tile.words}
        </Text>
      </View>
      {lit ? <Ring radius={TV.tile.radius} colors={colors} /> : null}
    </View>
  );
}
