/**
 * The small parts Control Center's tiles are drawn from, which System
 * Settings, the battery panel and the tiles' pages draw with too
 * (docs/design.html, "Control Center" and "Settings"): a round knob holding
 * a glyph, the chip a slider's glyph sits on, a slider's ink fill, the
 * reading's bar with the charge limit's tick.
 */

import { Svg, Text, View } from "@mirinjs/metal";
import { CLEAR, ON_COLOUR, pill, RADIUS, type RistrettoName, SHADOW, SPACE, TYPE, toneOf, useColors, useDark, useIncreaseContrast } from "../theme/index.ts";
import { useControlColors } from "./colors.ts";

/** How much tighter a filled knob's corner is: a share of its size (a tile that is on, a thing with a colour). */
const FILLED_CORNER = 0.31;

/**
 * A glyph on a round knob: a Settings row's (40, its circle at rest), a
 * sidebar pill's (26), a wide tile's (44). `on` fills it with the accent
 * with the tighter corner, as a tile that is on; `colour` is a thing with a
 * colour of its own (SE-18: Keep Awake's green): that colour's tile under a
 * white glyph, its Light tone by day and its deep glyph tone by night
 * (CO-14), with the same corner, on or off.
 */
export function Knob({
  glyph,
  size = 40,
  glyphSize = 18,
  on = false,
  colour,
  ground,
}: {
  glyph: string;
  size?: number;
  glyphSize?: number;
  on?: boolean;
  colour?: RistrettoName;
  ground?: string;
}) {
  const colors = useControlColors();
  const dark = useDark();
  const tile = colour ? toneOf(colour, dark).tile : null;
  const filled = on || tile !== null;
  return (
    <View
      style={{
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: filled ? Math.round(size * FILLED_CORNER) : size / 2,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: tile ?? (on ? colors.on : (ground ?? colors.knobRest)),
      }}
    >
      <Svg markup={glyph} size={glyphSize} color={tile ? ON_COLOUR : on ? colors.onInk : colors.offInk} />
    </View>
  );
}

/** The chip a slider's glyph sits on: 32 across. */
export const GLYPH_DISC = 32;

/**
 * A slider's glyph on its chip, the surface's colour, in the text. Once the fill reaches it (`onFill`: past its
 * middle) the chip goes and the glyph takes the fill's ink, as the level's words do (D841: a slider's glyph and level
 * are the text on its fill; by night the fill is milk, so the glass's light words would vanish on it, D923).
 */
export function GlyphDisc({ glyph, onFill = false }: { glyph: string; onFill?: boolean }) {
  const colors = useControlColors();
  return (
    <View
      style={{
        width: GLYPH_DISC,
        height: GLYPH_DISC,
        borderRadius: pill(GLYPH_DISC),
        flexShrink: 0,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: onFill ? CLEAR : colors.chip,
      }}
    >
      <Svg markup={glyph} size={18} color={onFill ? colors.fillInk : colors.text} />
    </View>
  );
}

/**
 * The ink fill of a slider `length` along a track `total` long: rounded at
 * the end it grows from (the track's corners, `radius`), square at its
 * moving edge until it nears the far end. `lifted` (Control Center's sliders,
 * as the frames draw them) gives it a small shadow by day; by night, on true
 * black, a shadow has nothing to darken.
 */
export function InkFill({
  testID,
  length,
  total,
  standing,
  radius,
  lifted = false,
}: {
  testID?: string;
  length: number;
  total: number;
  standing: boolean;
  radius: number;
  lifted?: boolean;
}) {
  const colors = useControlColors();
  const dark = useDark();
  if (length <= 0) return null;
  const r = radius;
  const rounded = Math.min(length, total);
  const square = length > r && length < total - r ? length - r : 0;
  const along = (size: number) => (standing ? { left: 0, right: 0, bottom: 0, height: size } : { top: 0, bottom: 0, left: 0, width: size });
  return (
    <>
      <View
        {...(testID ? { testID } : {})}
        style={{
          position: "absolute",
          ...along(rounded),
          borderRadius: Math.min(r, rounded / 2),
          backgroundColor: colors.fill,
          ...(lifted && !dark ? { shadow: SHADOW.sm } : {}),
        }}
      />
      {square > 0 && (
        <View
          style={{
            position: "absolute",
            ...(standing ? { left: 0, right: 0, bottom: r, height: square } : { top: 0, bottom: 0, left: r, width: square }),
            backgroundColor: colors.fill,
          }}
        />
      )}
    </>
  );
}

/** The outline round a slider's track under Increase contrast (D1161, D1250): a hairline that holds 3:1. */
export const TRACK_EDGE = 1;

/**
 * A slider's edge under Increase contrast (D1161, D1250, CO-6): an outline round its whole track, over the fill, in the
 * glass control edge on glass (3:1 on the floored ground) and the control edge on a card or a window (3:1 there), so
 * the track's length shows whatever the fill is and whatever is behind it. It lies over its holder (absolutely, its
 * `radius`). By default the frames' track wears none, unless `outlined`: a quiet hairline where the fill has its
 * ground's colour (white on a white card, in Light).
 */
export function TrackEdge({ radius, outlined }: { radius: number; outlined?: boolean }) {
  const panel = useControlColors();
  const window = useColors();
  const contrast = useIncreaseContrast();
  if (!contrast && !outlined) return null;
  const edge = contrast ? (panel.edge ?? window.controlEdge) : window.separator;
  return (
    <View
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
        borderRadius: radius,
        borderWidth: TRACK_EDGE,
        borderColor: edge,
        backgroundColor: CLEAR,
      }}
    />
  );
}

/** Under this charge a reading turns error's red (CO-13). */
export const LOW_CHARGE = 10;
/** Under this charge a reading turns warning's peach (CO-13). */
export const LOW_WARNING = 20;

/**
 * A reading's bar filled to `percent` in the battery's green, warning's peach under 20 % and error's red under
 * 10 % (CO-13: a reading is its own colour, never "on"; a bar is a mark, its Light tone by day and its Dark tone by
 * night), with a tick at the charge limit (the battery row, the battery panel's gauge, Settings' battery hero).
 * Widths are shares of the bar, so it fits whatever room it is given.
 */
export function LimitBar({ percent, limit, height, label }: { percent: number; limit: number | null; height: number; label?: boolean }) {
  const colors = useControlColors();
  const reading = toneOf(percent < LOW_CHARGE ? "red" : percent < LOW_WARNING ? "peach" : "green", useDark()).mark;
  const share = (value: number): `${number}%` => `${Math.min(Math.max(value, 0), 100)}%`;
  const tick = height + 8;
  return (
    <View style={{ flex: 1, height, borderRadius: height / 2, backgroundColor: colors.line, position: "relative" }}>
      <View
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          bottom: 0,
          width: share(percent),
          borderRadius: height / 2,
          backgroundColor: reading,
        }}
      />
      {limit !== null && limit < 100 && (
        <View style={{ position: "absolute", left: 0, right: 0, top: -4, height: tick, flexDirection: "row" }}>
          <View style={{ width: share(limit) }} />
          <View testID="limit-tick" style={{ marginLeft: -1, width: 2, height: tick, borderRadius: pill(RADIUS.thumb), backgroundColor: colors.muted }} />
          {label && (
            <View style={{ position: "absolute", left: 0, right: 0, top: -14, flexDirection: "row" }}>
              <View style={{ width: share(limit), marginLeft: -SPACE.m }} />
              <Text style={{ fontSize: TYPE.panel.micro.size, color: colors.muted }}>{String(limit)}</Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
}
