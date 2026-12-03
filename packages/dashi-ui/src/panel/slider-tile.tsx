/**
 * Control Center's sliders (docs/design.html, "Control Center"), in the Mochi
 * frames' dress (D1001): the track is a well in the glass (the text at 8 % by
 * day, white at 12 % by night), the fill is paper (white by day under a small
 * shadow, milk by night), and the glyph and the level on it take the fill's
 * ink (D841, D923). Under Increase contrast (D1161, D1250) the track wears an
 * outline that holds 3:1 and by day the fill is the text's ink (white holds
 * 1.32:1 on lilac glass).
 *
 * - **standing** (a tall tile): the level at the top at rest, the glyph on a
 *   chip at the bottom, the tile's 18 corners.
 * - **flat** (a lying tile of the grid): the frames' "Display" over a 36 pill,
 *   the glyph at its left and the level at its right: the name is a heading
 *   above the bar, never a chip on it.
 * - **lying** with a `lead` (Sound's apps, 48 tall): the app's icon on its
 *   chip, then its name on a chip, the level at the right; once the fill
 *   passes the name its chip goes and the words take the fill's ink, as the
 *   glyph's chip does (D923), so they never vanish on milk by night.
 */

import { Svg, Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { useFigures } from "../figures.tsx";
import { fillLength, levelAt } from "../slider-math.ts";
import { pill, SHADOW, SPACE, TYPE, useDark, WEIGHT } from "../theme/index.ts";
import { useControlColors } from "./colors.ts";
import { GLYPH_DISC, GlyphDisc, InkFill, TrackEdge } from "./parts.tsx";
import { TILE } from "./tiles.tsx";

export interface SliderLook {
  testID: string;
  title: string;
  glyph: string;
  level: number;
  /** What the level reads ("68%", "Muted"). */
  value: string;
  width: number;
  height: number;
}

type Bounds = { x: number; y: number; width: number; height: number };

/** A press or a drag on a track `standing` or lying: the level under the pointer. */
const dragTo = (onLevel: (level: number) => void, standing: boolean) => (x: number, y: number, bounds?: Bounds) => {
  if (bounds) onLevel(levelAt(bounds, x, y, standing));
};

/** The level's words: on the fill its ink, on the track the text. */
function Level({ value, onFill }: { value: string; onFill: boolean }) {
  const colors = useControlColors();
  // A level that moves with the drag keeps its place (TY-4, D1101).
  const figures = useFigures();
  return <Text style={{ fontSize: TYPE.secondary.size, fontWeight: WEIGHT.semibold, color: onFill ? colors.fillInk : colors.text, ...figures }}>{value}</Text>;
}

/** The frames' flat slider: its name over a 36 pill, its fill a pill too, the glyph at the left, the level at the right. */
function FlatSlider({ look, onLevel }: { look: SliderLook; onLevel: (level: number) => void }) {
  const colors = useControlColors();
  const dark = useDark();
  const radius = pill(TILE.flatBar);
  const fill = fillLength(look.level, look.width);
  const onFill = (from: number) => fill > from;
  return (
    <View
      testID={look.testID}
      accessibilityRole="group"
      accessibilityLabel={`${look.title}, ${look.value}`}
      style={{ flex: 1, flexDirection: "column", justifyContent: "flex-end", gap: SPACE.m }}
    >
      <View style={{ paddingHorizontal: SPACE.xs }}>
        <Text
          numberOfLines={1}
          style={{ fontSize: TYPE.panel.detail.size, lineHeight: TYPE.panel.detail.line, fontWeight: WEIGHT.semibold, color: colors.muted }}
        >
          {look.title}
        </Text>
      </View>
      <View
        testID={`${look.testID}-bar`}
        onPointer={(event) => dragTo(onLevel, false)(event.x, event.y, event.bounds)}
        style={{ height: TILE.flatBar, position: "relative", borderRadius: radius, backgroundColor: colors.well, overflow: "hidden" }}
      >
        {fill > 0 && (
          <View
            testID={`${look.testID}-fill`}
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              bottom: 0,
              width: fill,
              borderRadius: Math.min(radius, fill / 2),
              backgroundColor: colors.fill,
              ...(dark ? {} : { shadow: SHADOW.sm }),
            }}
          />
        )}
        <TrackEdge radius={radius} />
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: SPACE.m, paddingHorizontal: SPACE.inset }}>
          <View testID={`${look.testID}-glyph`}>
            <Svg markup={look.glyph} size={TILE.flatGlyph} color={onFill(SPACE.inset + TILE.flatGlyph / 2) ? colors.fillInk : colors.text} />
          </View>
          <View style={{ marginLeft: "auto" }}>
            <Level value={look.value} onFill={onFill(look.width - TILE.valueRoom.lying)} />
          </View>
        </View>
      </View>
    </View>
  );
}

/**
 * A slider tile: standing, flat (the grid's), or lying with a `lead` in its glyph's place (an app's icon on its
 * chip: Sound's apps), a pill.
 */
export function SliderTile({ look, standing, onLevel, lead }: { look: SliderLook; standing: boolean; onLevel: (level: number) => void; lead?: ReactNode }) {
  const colors = useControlColors();
  if (!standing && lead === undefined) return <FlatSlider look={look} onLevel={onLevel} />;
  // Standing, a tile's corners; lying, a pill (Sound's apps), as the flat bar is.
  const radius = standing ? Math.min(TILE.radius, pill(look.width)) : pill(look.height);
  const length = standing ? look.height : look.width;
  const fill = fillLength(look.level, length);
  // Words on the fill take its ink; on the track, the text.
  const valueOnFill = standing ? fill > look.height - TILE.valueRoom.standing : fill > look.width - TILE.valueRoom.lying;
  // The name's chip, past the lead: once the fill reaches it, the chip is the fill's own paper under the fill's ink, so
  // its words never sit light on milk by night (D923's model, D1001); covered whole, it is one with the fill.
  const nameOnFill = !standing && fill > SPACE.inset + GLYPH_DISC;
  return (
    <View
      testID={look.testID}
      onPointer={(event) => dragTo(onLevel, standing)(event.x, event.y, event.bounds)}
      accessibilityRole="group"
      accessibilityLabel={`${look.title}, ${look.value}`}
      style={{ flex: 1, position: "relative", borderRadius: radius, backgroundColor: colors.well, overflow: "hidden" }}
    >
      <InkFill length={fill} total={length} standing={standing} radius={radius} lifted />
      <TrackEdge radius={radius} />
      {standing ? (
        <>
          <View style={{ position: "absolute", top: TILE.levelTop, left: 0, right: 0, alignItems: "center" }}>
            <Level value={look.value} onFill={valueOnFill} />
          </View>
          <View style={{ position: "absolute", bottom: TILE.glyphBottom, left: 0, right: 0, alignItems: "center" }}>
            <GlyphDisc glyph={look.glyph} onFill={fill >= TILE.glyphBottom + GLYPH_DISC / 2} />
          </View>
        </>
      ) : (
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: SPACE.gap, paddingLeft: SPACE.inset, paddingRight: SPACE.button }}>
          {lead}
          <View
            testID={`${look.testID}-name`}
            style={{
              paddingHorizontal: SPACE.m,
              paddingVertical: SPACE.xxs,
              borderRadius: TILE.chipRadius,
              backgroundColor: nameOnFill ? colors.fill : colors.chip,
            }}
          >
            <Text style={{ fontSize: TYPE.secondary.size, fontWeight: WEIGHT.semibold, color: nameOnFill ? colors.fillInk : colors.text }}>{look.title}</Text>
          </View>
          <View style={{ marginLeft: "auto" }}>
            <Level value={look.value} onFill={valueOnFill} />
          </View>
        </View>
      )}
    </View>
  );
}
