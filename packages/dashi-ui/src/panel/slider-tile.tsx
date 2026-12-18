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
 * - **flat** (a lying tile of the grid): the frames' "Display" over a 48 pill,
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
import { CHEVRON_RIGHT } from "../glyphs.ts";
import { fillLength, levelAt } from "../slider-math.ts";
import { pill, SPACE, TYPE, WEIGHT } from "../theme/index.ts";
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

interface FlatActions {
  onOpen?: () => void;
  detail?: string;
  speaker?: { label: string; toggle: () => void };
}

/** Even when the fill runs through the digits, every part of the level has the right ink. */
function FlatLevel({ look, fill }: { look: SliderLook; fill: number }) {
  const room = TILE.valueRoom.lying + SPACE.inset;
  const covered = Math.max(0, fill - look.width + room);
  const line = (onFill: boolean) => (
    <View style={{ width: room, paddingRight: SPACE.button, alignItems: "flex-end" }}>
      <Level value={look.value} onFill={onFill} />
    </View>
  );
  return (
    <View style={{ marginLeft: "auto", width: room }}>
      {line(false)}
      {covered > 0 && <View style={{ position: "absolute", left: 0, top: 0, width: covered, overflow: "hidden" }}>{line(true)}</View>}
    </View>
  );
}

function FlatSlider({ look, onLevel, onOpen, speaker, detail }: { look: SliderLook; onLevel: (level: number) => void } & FlatActions) {
  const colors = useControlColors();
  const radius = pill(TILE.flatBar);
  const fill = fillLength(look.level, look.width);
  const lit = fill > SPACE.inset + TILE.flatGlyph / 2;
  const lead = speaker?.toggle ?? onOpen;
  const inset = lead ? TILE.knob : 0;
  return (
    <View
      testID={look.testID}
      accessibilityRole="group"
      accessibilityLabel={`${look.title}, ${look.value}`}
      style={{ flex: 1, flexDirection: "column", justifyContent: "center", gap: SPACE.s }}
    >
      <View
        testID={`${look.testID}-heading`}
        onPress={onOpen}
        {...(onOpen ? { accessibilityRole: "button" as const, accessibilityLabel: look.title } : {})}
        style={{ paddingHorizontal: SPACE.xs, flexDirection: "row", alignItems: "center", gap: SPACE.xs }}
      >
        <Text style={{ fontSize: TYPE.panel.body.size, lineHeight: TYPE.panel.body.line, fontWeight: WEIGHT.semibold, color: colors.muted }}>{look.title}</Text>
        {detail && (
          <View style={{ flexShrink: 1, minWidth: 0, overflow: "hidden" }}>
            <Text numberOfLines={1} style={{ fontSize: TYPE.panel.detail.size, color: colors.muted }}>{`· ${detail}`}</Text>
          </View>
        )}
        {onOpen && <Svg markup={CHEVRON_RIGHT} size={SPACE.inset} color={colors.muted} />}
      </View>
      <View
        testID={`${look.testID}-bar`}
        style={{ height: TILE.flatBar, position: "relative", borderRadius: radius, backgroundColor: colors.well, overflow: "hidden" }}
      >
        <InkFill testID={`${look.testID}-fill`} length={fill} total={look.width} standing={false} radius={radius} lifted />
        <TrackEdge radius={radius} />
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", paddingLeft: SPACE.inset }}>
          <View testID={`${look.testID}-glyph`}>
            <Svg markup={look.glyph} size={TILE.flatGlyph} color={lit ? colors.fillInk : colors.text} />
          </View>
          <FlatLevel look={look} fill={fill} />
        </View>
        <View
          testID={`${look.testID}-track`}
          onPointer={({ x, y, bounds }) => {
            // The lead button and track cannot overlap. A captured drag can still reach zero.
            if (bounds) onLevel(levelAt({ ...bounds, x: bounds.x - inset, width: bounds.width + inset }, x, y, false));
          }}
          style={{ position: "absolute", left: inset, right: 0, top: 0, bottom: 0 }}
        />
        {lead && (
          <View
            testID={`${look.testID}-lead`}
            onPress={lead}
            accessibilityRole="button"
            accessibilityLabel={speaker?.label ?? look.title}
            style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: TILE.knob }}
          />
        )}
      </View>
    </View>
  );
}

/**
 * A slider tile: standing, flat (the grid's), or lying with a `lead` in its glyph's place (an app's icon on its
 * chip: Sound's apps), a pill.
 */
export function SliderTile({
  look,
  standing,
  onLevel,
  lead,
  ...actions
}: { look: SliderLook; standing: boolean; onLevel: (level: number) => void; lead?: ReactNode } & FlatActions) {
  const colors = useControlColors();
  if (!standing && lead === undefined) return <FlatSlider look={look} onLevel={onLevel} {...actions} />;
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
