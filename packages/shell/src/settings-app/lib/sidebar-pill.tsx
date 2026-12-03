/**
 * The sidebar's rows: a pane as a pill-shaped row, and a group's plain
 * label. A pane's row is an option of the sidebar's list (one Tab stop, the
 * arrows choose as they go: KB-1), not a button.
 */

import {
  ChosenBar,
  ChosenTick,
  Knob,
  ON_COLOUR,
  pill,
  type RistrettoName,
  rowLook,
  SPACE,
  TYPE,
  toneOf,
  useColors,
  useControlColors,
  useDark,
  useTextScale,
  WEIGHT,
} from "@dashi/ui";
import { type Bounds, Text, View } from "@mirinjs/metal";
import { SIDEBAR } from "./sidebar-measures.ts";

/** A row's measures beyond SIDEBAR's: the gap after the knob, its end, the place word's width, the agents' count. */
const PANE_ROW = { afterKnob: 9, end: SPACE.gap, where: 84, badge: 18, glyph: 15 } as const;

/**
 * A pane: its glyph on a tile of the pane's colour (SE-18: white on the
 * colour's Light tone by day, on its deep glyph tone by night, rounded like a
 * knob, 8 on 26), its name, a count at the end. Chosen, it is the chosen row
 * (CO-9, SE-2: by day a wash of the accent under the text, by night its deep
 * tone under white; a neutral wash while the window has no focus), and its
 * tile stays as it is. A search result sits on its pane's tile and says its
 * pane at the end (`where`), and Agents its count of agents waiting for you
 * (`badge`).
 */
export function PaneRow({
  testID,
  label,
  glyph,
  colour,
  selected,
  badge,
  where,
  onPress,
  onLayout,
}: {
  testID: string;
  label: string;
  glyph: string;
  /** The pane's colour (SE-18, `PaneInfo.colour`): its tile's. */
  colour: RistrettoName;
  selected: boolean;
  badge?: number;
  where?: string;
  onPress: () => void;
  onLayout?: (bounds: Bounds) => void;
}) {
  const colors = useControlColors();
  const look = rowLook(useColors(), selected);
  // Text size reaches Settings' sidebar (TY-3): a pane's row, its knob and its name grow together.
  const { type, at } = useTextScale();
  const height = at(SIDEBAR.row);
  return (
    <View
      testID={testID}
      focusable
      accessibilityRole="option"
      accessibilityLabel={badge !== undefined && badge > 0 ? `${label} — ${badge}` : label}
      accessibilityState={{ selected }}
      onPress={onPress}
      {...(onLayout ? { onLayout } : {})}
      style={{
        height,
        flexShrink: 0,
        position: "relative",
        flexDirection: "row",
        alignItems: "center",
        gap: PANE_ROW.afterKnob,
        paddingLeft: PILL_INSET,
        paddingRight: PANE_ROW.end,
        borderRadius: pill(height),
        backgroundColor: look.ground,
        hoverBackgroundColor: selected ? look.hover : colors.knobOff,
        focusRingColor: colors.focus,
      }}
    >
      {/* The knob sits 3 in, over where the bar would be: the bar stands just outside the pill (CO-9, D1105). */}
      {selected && <ChosenBar testID={`${testID}:bar`} left={-SPACE.s} />}
      <Knob glyph={glyph} size={at(SIDEBAR.knob)} glyphSize={at(PANE_ROW.glyph)} colour={colour} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          numberOfLines={1}
          style={{ fontSize: type.body.size, fontWeight: selected ? WEIGHT.semibold : WEIGHT.regular, color: selected ? look.ink : colors.text }}
        >
          {label}
        </Text>
      </View>
      {where !== undefined && (
        <View testID={`${testID}:where`} style={{ flexShrink: 0, maxWidth: PANE_ROW.where }}>
          <Text numberOfLines={1} style={{ fontSize: type.caption.size, color: selected ? look.quiet : colors.muted }}>
            {where}
          </Text>
        </View>
      )}
      {badge !== undefined && badge > 0 && <Waiting testID={`${testID}:badge`} count={badge} />}
      {selected && <ChosenTick testID={`${testID}:tick`} />}
    </View>
  );
}

/** How many agents wait for you: attention's pink under white (CO-15, CO-14), since an agent that asks is pink. */
function Waiting({ testID, count }: { testID: string; count: number }) {
  const asking = toneOf("pink", useDark()).fill;
  return (
    <View
      testID={testID}
      style={{
        height: PANE_ROW.badge,
        minWidth: PANE_ROW.badge,
        paddingLeft: SPACE.s,
        paddingRight: SPACE.s,
        borderRadius: pill(PANE_ROW.badge),
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: asking,
      }}
    >
      <Text style={{ fontSize: TYPE.panel.micro.size, fontWeight: WEIGHT.semibold, color: ON_COLOUR }}>{String(count)}</Text>
    </View>
  );
}

/** A pill's inset before its knob: a group's label starts there too, on the knobs' left edge. */
export const PILL_INSET = SIDEBAR.pillInset;
/**
 * A group's plain label, on the knobs' left edge, in the one sidebar's voice (D1101): 11 SemiBold, the sub, as
 * written (Title case, never capitals), its line at the foot of its 28, so it sits 2 over its first pane (the list's
 * gap) and 16 under the rows above.
 */
export function GroupLabel({ children }: { children: string }) {
  const colors = useControlColors();
  return (
    <View style={{ height: SIDEBAR.label, flexShrink: 0, justifyContent: "flex-end", paddingLeft: PILL_INSET }}>
      <Text style={{ fontSize: TYPE.caption.size, lineHeight: TYPE.caption.line, fontWeight: WEIGHT.semibold, color: colors.muted }}>{children}</Text>
    </View>
  );
}
