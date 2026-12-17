/**
 * The segmented control (UI-2): one of a few, side by side, in one Tab stop
 * where the arrows move and Space or Return picks. Two looks (TK-2). The
 * window look is a sunk track 26 at radius 8, the chosen segment the accent
 * under white (CO-2: by night its deep tone, CO-14) at radius 6 with shadow
 * sm, on glass too (Files' view switch, D839); a segment may be a glyph,
 * named for screen readers by its label. The panel look is Settings' pills: a hairline
 * track, pills 32 tall whose chosen one wears the "on" with the tighter
 * corner (on the spring), and, folded past five (folded.tsx), a "More" pill
 * in the same track.
 */

import { type Bounds, Svg, Text, View } from "@mirinjs/metal";
import { createContext, useContext } from "react";
import type { Look } from "./button-measures.ts";
import type { Choice } from "./choices.tsx";
import { useControlState } from "./control-state.tsx";
import { CHEVRON_DOWN } from "./glyphs.ts";
import { KeyOver } from "./key-layer.tsx";
import { useControlColors, useSpring } from "./panel/index.ts";
import { CLEAR, SHADOW, SPACE, useColors, useIncreaseContrast, useTextScale, WEIGHT } from "./theme/index.ts";

/**
 * The window look's measures: a track 26 tall at radius 8, 2 in (under Increase contrast its 1 outline taken from that,
 * D1161, D1250); a segment one step in at 6; a glyph 16.
 */
export const SEGMENTED_WINDOW = { height: 26, inset: 2, edge: 1, trackRadius: 8, segmentRadius: 6, padding: SPACE.inset, glyph: 16 } as const;
/**
 * The panel look's: 4 in (under Increase contrast its 1 outline taken from that, D1161, D1250), 4 apart; a pill 32
 * tall, 12 in (9 with six or more), radius 16, 11 when chosen.
 */
export const SEGMENTED = { padding: 4, edge: 1, gap: 4, height: 32, radius: 16, chosenRadius: 11, inset: 12, tightInset: 9, tightFrom: 6 } as const;

/** A folded row's last pill (folded.tsx): "More" and a chevron; never chosen, washed while its menu is open. */
export interface MorePill {
  open: boolean;
  onPress: (bounds: Bounds | undefined) => void;
  onLayout: (bounds: Bounds) => void;
}

export interface SegmentedProps<T extends string | number> {
  options: ReadonlyArray<Choice<T>>;
  value: T;
  onChange: (value: T) => void;
  testID: string;
  disabled?: boolean;
  /** Keyboard focus is in it (`data-focused`, the gallery's state rows); real keyboard focus is Metal's ring (KB-2). */
  focused?: boolean;
  /** Every segment this wide; by default each fits its label. */
  segmentWidth?: number;
  look?: Look;
  /** The panel look, folded: a "More" pill at the end of the track. */
  more?: MorePill;
}

/** How a row of pills was laid out: whether it took more than one line, and how wide it was. */
export interface PillsLaid {
  wrapped: boolean;
  width: number;
}

/** Told, as the panel's pills are laid out, whether they wrapped and how wide they were (a Settings row then puts them under its words). */
export const PillsWrapped = createContext<((laid: PillsLaid) => void) | null>(null);

/** Whether a row of pills `height` tall took more than one line. */
export const pillsWrapped = (height: number): boolean => height > SEGMENTED.height + 2 * SEGMENTED.padding + 1;

export function Segmented<T extends string | number>(props: SegmentedProps<T>) {
  return props.look === "panel" ? <PanelTrack {...props} /> : <WindowTrack {...props} />;
}

function WindowTrack<T extends string | number>({ options, value, onChange, testID, segmentWidth, disabled, focused }: SegmentedProps<T>) {
  const colors = useColors();
  const state = useControlState({ disabled, focused });
  const m = SEGMENTED_WINDOW;
  // Text size reaches the track (TY-3): its segments' words and its height grow together.
  const { at } = useTextScale();
  // Under Increase contrast the track keeps a 3:1 edge (D1161, D1250, CO-6), taken from its inset: same-size segments.
  const edge = useIncreaseContrast() ? m.edge : 0;
  return (
    <View
      testID={testID}
      focusGroup
      accessibilityRole="tablist"
      data-focused={state.focused}
      style={{
        flexDirection: "row",
        flexShrink: 0,
        height: at(m.height),
        padding: m.inset - edge,
        gap: m.inset,
        borderRadius: m.trackRadius,
        ...(edge > 0 ? { borderWidth: edge, borderColor: colors.controlEdge } : {}),
        backgroundColor: colors.button,
        opacity: state.opacity,
      }}
    >
      {options.map((option) => (
        <WindowSegment
          key={String(option.value)}
          option={option}
          chosen={option.value === value}
          width={segmentWidth}
          testID={`${testID}:${option.value}`}
          onPress={disabled ? undefined : () => onChange(option.value)}
        />
      ))}
    </View>
  );
}

/** One segment: the accent under white when chosen, a wash under the pointer, deeper while held. */
function WindowSegment<T>({
  option,
  chosen,
  width,
  testID,
  onPress,
}: {
  option: Choice<T>;
  chosen: boolean;
  width?: number;
  testID: string;
  onPress?: () => void;
}) {
  const colors = useColors();
  const state = useControlState({ disabled: onPress === undefined });
  const { type } = useTextScale();
  // The chosen segment is the accent under white, on a window's ground and on glass alike (D839).
  const rest = chosen ? (state.pressed ? colors.selectionPressed : colors.selection) : CLEAR;
  return (
    <View
      testID={testID}
      focusable={onPress !== undefined}
      accessibilityRole="tab"
      accessibilityLabel={option.label}
      accessibilityState={{ selected: chosen }}
      onPress={onPress}
      onPointer={state.onPointer}
      style={{
        ...(width !== undefined ? { width } : { paddingHorizontal: SEGMENTED_WINDOW.padding }),
        borderRadius: SEGMENTED_WINDOW.segmentRadius,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: state.pressed && !chosen ? colors.pressed : rest,
        hoverBackgroundColor: onPress === undefined || chosen ? rest : state.pressed ? colors.pressed : colors.button,
        ...(chosen ? { shadow: SHADOW.sm } : {}),
        focusRingColor: colors.focusRing,
      }}
    >
      {option.glyph !== undefined ? (
        <Svg markup={option.glyph} size={SEGMENTED_WINDOW.glyph} color={chosen ? colors.onAccent : colors.textMuted} />
      ) : (
        <Text
          numberOfLines={1}
          style={{
            fontSize: type.secondary.size,
            fontWeight: chosen ? WEIGHT.semibold : WEIGHT.regular,
            color: chosen ? colors.onAccent : colors.text,
            textAlign: "center",
          }}
        >
          {option.label}
        </Text>
      )}
      <KeyOver keys={option.keys} testID={`${testID}:key`} drop={SEGMENTED_WINDOW.inset + SEGMENTED_WINDOW.edge} />
    </View>
  );
}

function PanelTrack<T extends string | number>({ options, value, onChange, testID, segmentWidth, disabled, focused, more }: SegmentedProps<T>) {
  const colors = useControlColors();
  const window = useColors();
  const report = useContext(PillsWrapped);
  const state = useControlState({ disabled, focused });
  // Under Increase contrast the track keeps a 3:1 edge (D1161, D1250, CO-6): the glass control edge on glass, else the
  // control edge.
  const edge = useIncreaseContrast() ? SEGMENTED.edge : 0;
  return (
    <View
      testID={testID}
      focusGroup
      accessibilityRole="group"
      data-focused={state.focused}
      {...(report ? { onLayout: (laid: { width: number; height: number }) => report({ wrapped: pillsWrapped(laid.height), width: laid.width }) } : {})}
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        flexShrink: 1,
        gap: SEGMENTED.gap,
        padding: SEGMENTED.padding - edge,
        borderRadius: SEGMENTED.radius + SEGMENTED.padding,
        ...(edge > 0 ? { borderWidth: edge, borderColor: colors.edge ?? window.controlEdge } : {}),
        backgroundColor: colors.line,
        opacity: state.opacity,
        focusRingColor: colors.focus,
      }}
    >
      {options.map((option) => (
        <PanelPill
          key={String(option.value)}
          option={option}
          chosen={option.value === value}
          tight={options.length >= SEGMENTED.tightFrom}
          width={segmentWidth}
          testID={`${testID}:${option.value}`}
          {...(disabled ? {} : { onPress: () => onChange(option.value) })}
        />
      ))}
      {more && <MoreSegment testID={`${testID}:more`} more={more} disabled={disabled === true} />}
    </View>
  );
}

function PanelPill<T>({
  option,
  chosen,
  testID,
  onPress,
  tight,
  width,
}: {
  option: Choice<T>;
  chosen: boolean;
  testID: string;
  onPress?: () => void;
  tight: boolean;
  width?: number;
}) {
  const colors = useControlColors();
  const { selectionPressed } = useColors();
  const state = useControlState({ disabled: onPress === undefined });
  const radius = useSpring(chosen ? SEGMENTED.chosenRadius : SEGMENTED.radius);
  const fill = chosen ? (state.pressed ? selectionPressed : colors.on) : state.pressed ? colors.lit : CLEAR;
  const ink = chosen ? colors.onInk : colors.offInk;
  // Text size reaches the pills (TY-3): their words and their height grow together.
  const { type, at } = useTextScale();
  return (
    <View
      testID={testID}
      focusable={onPress !== undefined}
      accessibilityRole="button"
      accessibilityLabel={option.label}
      accessibilityState={{ selected: chosen }}
      onPointer={state.onPointer}
      {...(onPress ? { onPress } : {})}
      style={{
        height: at(SEGMENTED.height),
        ...(width !== undefined ? { width } : { paddingHorizontal: tight ? SEGMENTED.tightInset : SEGMENTED.inset }),
        borderRadius: radius,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: fill,
        hoverBackgroundColor: chosen ? fill : colors.knobOff,
      }}
    >
      {option.glyph !== undefined ? (
        <Svg markup={option.glyph} size={SEGMENTED_WINDOW.glyph} color={ink} />
      ) : (
        <Text numberOfLines={1} style={{ textAlign: "center", fontSize: type.secondary.size, fontWeight: WEIGHT.semibold, color: ink }}>
          {option.label}
        </Text>
      )}
    </View>
  );
}

function MoreSegment({ testID, more, disabled }: { testID: string; more: MorePill; disabled: boolean }) {
  const colors = useControlColors();
  const { type, at } = useTextScale();
  return (
    <View
      testID={testID}
      focusable={!disabled}
      accessibilityRole="button"
      accessibilityLabel="More choices"
      accessibilityState={{ expanded: more.open, disabled }}
      {...(disabled ? {} : { onPress: (event: { bounds?: Bounds }) => more.onPress(event.bounds) })}
      onLayout={more.onLayout}
      style={{
        height: at(SEGMENTED.height),
        paddingLeft: SEGMENTED.inset,
        // The chevron's own drawing keeps room at its side: one step less, so the pill looks even.
        paddingRight: SEGMENTED.inset - SPACE.xxs,
        borderRadius: SEGMENTED.radius,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: SPACE.xxs,
        backgroundColor: more.open ? colors.knobOff : CLEAR,
        hoverBackgroundColor: disabled ? CLEAR : colors.knobOff,
      }}
    >
      <Text numberOfLines={1} style={{ fontSize: type.secondary.size, fontWeight: WEIGHT.semibold, color: colors.offInk }}>
        More
      </Text>
      <Svg markup={CHEVRON_DOWN} size={SPACE.inset} color={colors.muted} />
    </View>
  );
}
