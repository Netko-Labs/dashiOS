/**
 * Control Center's tiles, the panel look's toggles (docs/design.html, "Control
 * Center"), drawn by the panel, Settings › Control Center's editor and Sound's
 * page alike (UI-1), in the Mochi frames' dress (desktop-control-center-*,
 * caffeine/control-center.png; D1000):
 *
 * - a **wide** tile is a card of the glass's fill, 18 round on or off, with a
 *   round 36 knob and its label; on, its knob wears the colour of the Settings
 *   pane it opens (CC-1, D841: the colour's tile under a white glyph, its Light
 *   tone by day and its deep glyph tone by night; the accent for one with no
 *   pane), the tile itself stays glass; off, the knob is a well in the tile
 *   under the text's glyph. The knob toggles; the label opens the tile's page
 *   (or toggles, without one).
 * - a **round** tile is its 18 glyph on a 32 disc with its name and its state
 *   under it ("Focus", "Off") on two 12-point lines, the disc wearing its
 *   colour as a wide tile's knob does; a press toggles.
 *
 * State is said in words, never colour alone (D1160): a round tile says On or
 * Off under its name, and a wide tile's line says it (the catalog's words).
 * With Add words and shapes (Settings › Accessibility, D1251) a knob that is
 * on also wears a tick at its foot. A knob's colour holds its white glyph at
 * 3:1 (`toneOf(…).knob`: green walks to its deep glyph tone by day, CO-6).
 *
 * Words are Ristretto's text and sub, never the text at a lower opacity (GL-1):
 * the floor counts them (CC-9). The sliders are slider-tile.tsx, the battery's
 * tile battery-tile.tsx. A dimmed tile is an applet's that isn't running (CC-3).
 */

import { type PointerInfo, Svg, Text, View } from "@mirinjs/metal";
import { useControlState } from "../control-state.tsx";
import { useFocusGap } from "../frosted.tsx";
import { CHECK, CHEVRON_RIGHT } from "../glyphs.ts";
import { type ControlPalette, ON_COLOUR, OPACITY, pill, type RistrettoName, SPACE, TYPE, toneOf, useDark, useWordsAndShapes, WEIGHT } from "../theme/index.ts";
import { useControlColors } from "./colors.ts";
import { pressInset, usePressWeight } from "./motion.ts";

/** A tile's measures (the frames' Control Center): its corners, its knob and glyph, a slider's bar and its chip, the battery's bar. */
export const TILE = {
  /** Every tile's corners, on or off. */
  radius: 18,
  /** A tile's height (the grid's row, 62): what a press weighs on. */
  row: 62,
  /** The hairline round a tile. */
  edge: 1,
  /** A wide tile's knob, a circle. */
  knob: 36,
  /** A round tile's disc behind its glyph (the 18 every knob's glyph is). */
  roundKnob: 32,
  glyph: 18,
  /**
   * A round tile's two lines (its name, its state: D1160) on 12-point lines, 2 more room above its disc than below
   * them, so the disc, the words' caps and the tile's edges keep about 4 points apart in the 62 row (D1251).
   */
  round: { line: 12, top: 2 },
  /** The tick at the foot of a knob that is on, with Add words and shapes (D1160, D1251): a disc ringed in the tile's ground, its glyph, how far it hangs out. */
  tick: { size: 14, ring: 2, glyph: 8, out: SPACE.xxs },
  /** The glyph leading a wide tile's second line (`detailGlyph`). */
  detailGlyph: 12,
  chipRadius: 10,
  bar: 8,
  /** A flat slider's bar under its name, a pill. */
  flatBar: 48,
  sliderRow: 78,
  /** A flat slider's glyph. */
  flatGlyph: 18,
  /** Where a standing slider's level and glyph sit from its ends. */
  levelTop: SPACE.inset,
  glyphBottom: SPACE.gap,
  /** How near the fill must come to a value's words before they take the fill's ink. */
  valueRoom: { standing: 24, lying: 48 },
} as const;

export interface TileLook {
  testID: string;
  title: string;
  detail: string | null;
  glyph: string;
  on: boolean;
  /** An applet's control while the applet isn't running: its last state, dimmed. */
  dim?: boolean;
  /** The colour its knob wears when on (CC-1: its Settings pane's); none or null: the accent. */
  colour?: RistrettoName | null;
  /** Its knob wears the colour's deep tone by day too, where white needs it: Keep Awake's rosewater bowl (M6, D1191). */
  deep?: boolean;
  /** A small glyph leading a wide tile's second line (Keep Awake's laptop: the lid option is on). */
  detailGlyph?: string;
  /**
   * The word a round tile says under its name (D1160): none, On or Off by `on`; a status says what it is
   * ("Connected"); null says nothing (a button: Lock).
   */
  state?: string | null;
}

/** A press anywhere on a round tile, or on a wide tile's knob. */
export interface TilePress {
  onToggle?: () => void;
  /** The label of a wide tile (a round one: Return). */
  onOpen?: () => void;
}

const dimmed = (dim: boolean | undefined) => (dim ? { opacity: OPACITY.half } : {});

/** A tile's ground: the glass's fill under the frames' hairline. */
export const tileGround = (colors: ControlPalette) => ({ backgroundColor: colors.off, borderWidth: TILE.edge, borderColor: colors.tileEdge });

/** A knob's fill and its glyph: the pane's colour's knob tone under white when on (the accent without one), a well when off. */
export function knobLook(look: Pick<TileLook, "on" | "colour" | "deep">, colors: ControlPalette, dark: boolean): { fill: string; glyph: string } {
  if (!look.on) return { fill: colors.well, glyph: colors.offInk };
  if (look.colour) return { fill: look.deep ? toneOf(look.colour, dark).fill : toneOf(look.colour, dark).knob, glyph: ON_COLOUR };
  return { fill: colors.on, glyph: colors.onInk };
}

/** The word under a round tile's name: its own (a status's), none (null), or On and Off. */
export const stateWord = (look: Pick<TileLook, "on" | "state">): string | null => (look.state !== undefined ? look.state : look.on ? "On" : "Off");

/**
 * The tick at the foot of a knob that is on, with Add words and shapes (D1160, D1251): a disc of the text's colour
 * under a tick of the ground's (white by day, black by night), ringed in that ground so it reads apart from the knob's
 * colour; nothing while off, nor by default (the words say it).
 */
function KnobTick({ testID, on, colors, dark }: { testID: string; on: boolean; colors: ControlPalette; dark: boolean }) {
  const shown = useWordsAndShapes();
  if (!on || !shown) return null;
  const { size, ring, glyph, out } = TILE.tick;
  const ground = dark ? colors.surface : ON_COLOUR;
  return (
    <View
      testID={`${testID}-tick`}
      style={{
        position: "absolute",
        right: -out,
        bottom: -out,
        width: size,
        height: size,
        borderRadius: pill(size),
        borderWidth: ring,
        borderColor: ground,
        backgroundColor: colors.text,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Svg markup={CHECK} size={glyph} color={ground} />
    </View>
  );
}

/** One press (M3, D1193): the tile held gives up `pressInset` on each side, as if 94 % of itself, and springs back. */
function usePressed(): { onPointer?: (event: PointerInfo) => void; margin: number } {
  const press = useControlState();
  const weight = usePressWeight(press.pressed);
  return { ...(press.onPointer ? { onPointer: press.onPointer } : {}), margin: pressInset(weight, TILE.row) };
}

export function WideTile({ look, onToggle, onOpen }: { look: TileLook } & TilePress) {
  const colors = useControlColors();
  const dark = useDark();
  const knob = knobLook(look, colors, dark);
  const gap = useFocusGap(false, colors.onInk);
  const { margin, ...press } = usePressed();
  return (
    <View
      testID={look.testID}
      {...press}
      onPress={onOpen ?? onToggle}
      accessibilityRole={onOpen ? "button" : "switch"}
      accessibilityLabel={look.title}
      accessibilityState={{ checked: look.on }}
      style={{
        flex: 1,
        marginTop: margin,
        marginBottom: margin,
        marginLeft: margin,
        marginRight: margin,
        flexDirection: "row",
        alignItems: "center",
        gap: SPACE.gap,
        paddingHorizontal: SPACE.gap,
        borderRadius: TILE.radius,
        ...tileGround(colors),
        ...gap,
        ...dimmed(look.dim),
      }}
    >
      <View
        testID={`${look.testID}-knob`}
        accessibilityRole={onToggle ? "switch" : "button"}
        accessibilityLabel={look.title}
        {...(onToggle ? { accessibilityState: { checked: look.on } } : {})}
        onPress={onToggle ?? onOpen}
        style={{
          width: TILE.knob,
          height: TILE.knob,
          borderRadius: pill(TILE.knob),
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: knob.fill,
        }}
      >
        <Svg markup={look.glyph} size={TILE.glyph} color={knob.glyph} />
        <KnobTick testID={`${look.testID}-knob`} on={look.on} colors={colors} dark={dark} />
      </View>
      <View style={{ flex: 1, flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text numberOfLines={1} style={{ fontSize: TYPE.body.size, lineHeight: TYPE.body.line, fontWeight: WEIGHT.semibold, color: colors.text }}>
            {look.title}
          </Text>
          {onOpen && <Svg markup={CHEVRON_RIGHT} size={SPACE.gap} color={colors.muted} />}
        </View>
        {look.detail !== null && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.xs }}>
            {look.detailGlyph !== undefined && (
              <View testID={`${look.testID}-detail-glyph`}>
                <Svg markup={look.detailGlyph} size={TILE.detailGlyph} color={colors.text} />
              </View>
            )}
            <Text numberOfLines={1} style={{ fontSize: TYPE.panel.detail.size, lineHeight: TYPE.panel.detail.line, color: colors.muted }}>
              {look.detail}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

export function RoundTile({ look, onToggle, onOpen }: { look: TileLook } & TilePress) {
  const colors = useControlColors();
  const dark = useDark();
  const knob = knobLook(look, colors, dark);
  const gap = useFocusGap(false, colors.onInk);
  const word = stateWord(look);
  const { margin, ...press } = usePressed();
  return (
    <View
      testID={look.testID}
      {...press}
      onPress={onToggle ?? onOpen}
      accessibilityRole="switch"
      accessibilityLabel={look.title}
      accessibilityState={{ checked: look.on }}
      style={{
        flex: 1,
        marginTop: margin,
        marginBottom: margin,
        marginLeft: margin,
        marginRight: margin,
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        paddingTop: TILE.round.top,
        borderRadius: TILE.radius,
        ...tileGround(colors),
        ...gap,
        ...dimmed(look.dim),
      }}
    >
      <View
        testID={`${look.testID}-knob`}
        style={{
          width: TILE.roundKnob,
          height: TILE.roundKnob,
          borderRadius: pill(TILE.roundKnob),
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: knob.fill,
        }}
      >
        <Svg markup={look.glyph} size={TILE.glyph} color={knob.glyph} />
        <KnobTick testID={`${look.testID}-knob`} on={look.on} colors={colors} dark={dark} />
      </View>
      <View testID={`${look.testID}-label`} onPress={onOpen} style={{ alignSelf: "stretch", flexDirection: "column", alignItems: "center" }}>
        <Text
          numberOfLines={1}
          style={{ fontSize: TYPE.panel.micro.size, lineHeight: TILE.round.line, fontWeight: WEIGHT.semibold, color: colors.text, textAlign: "center" }}
        >
          {look.title}
        </Text>
        {word !== null && (
          <Text numberOfLines={1} style={{ fontSize: TYPE.panel.micro.size, lineHeight: TILE.round.line, color: colors.muted, textAlign: "center" }}>
            {word}
          </Text>
        )}
      </View>
    </View>
  );
}
