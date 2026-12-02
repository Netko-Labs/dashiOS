/**
 * Control Center's battery tile (docs/design.html, "Control Center", the
 * battery row): the glyph on a quiet knob, the charge, its bar with a tick at
 * the limit (a reading, never on: CC-1, CO-13), and the time. A press opens
 * the battery panel.
 */

import { Svg, Text, View } from "@mirinjs/metal";
import { pill, RADIUS, SPACE, TYPE, WEIGHT } from "../theme/index.ts";
import { useControlColors } from "./colors.ts";
import { LimitBar } from "./parts.tsx";
import { TILE } from "./tiles.tsx";

export interface BatteryLook {
  percent: number;
  charging: boolean;
  /** The charge limit (a tick on the bar), null without one. */
  limit: number | null;
  /** "5 h 10 min", "16 min to 80%"; null when the battery can't say. */
  time: string | null;
  glyph: string;
}

/** The battery's tile: a press opens the battery panel. */
export function BatteryTile({ look, onOpen }: { look: BatteryLook; onOpen: () => void }) {
  const colors = useControlColors();
  return (
    <View
      testID="cc-battery"
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={look.time ? `Battery ${look.percent}%, ${look.time}` : `Battery ${look.percent}%`}
      style={{
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        gap: SPACE.gap,
        paddingLeft: SPACE.s,
        paddingRight: SPACE.page,
        borderRadius: RADIUS.panel,
        backgroundColor: colors.off,
      }}
    >
      <View
        style={{
          width: TILE.knob,
          height: TILE.knob,
          borderRadius: pill(TILE.knob),
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.knobOff,
        }}
      >
        <Svg markup={look.glyph} size={TILE.glyph} color={colors.offInk} />
      </View>
      <Text style={{ fontSize: TYPE.panel.body.size, fontWeight: WEIGHT.semibold, color: colors.offInk }}>{`${look.percent}%`}</Text>
      <LimitBar percent={look.percent} limit={look.limit} height={TILE.bar} />
      {look.time && <Text style={{ fontSize: TYPE.panel.body.size, color: colors.muted }}>{look.time}</Text>}
    </View>
  );
}
