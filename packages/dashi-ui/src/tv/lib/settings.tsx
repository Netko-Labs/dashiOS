/** The TV's settings: a list of names and what each is now. Up and Down go along it, Left and Right change the one the ring is on. */

import { Svg, Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { CHEVRON_LEFT, CHEVRON_RIGHT } from "../../glyphs.ts";
import { CLEAR, type LoginColors, useType, WEIGHT } from "../../theme/index.ts";
import type { TvSetting } from "../types.ts";
import { TV, windowStart } from "./measures.ts";
import { Ring } from "./ring.tsx";
import { useTv } from "./unit.tsx";

export interface SettingsProps {
  settings: readonly TvSetting[];
  /** The line with the ring. */
  at: number;
  time: string;
  colors: LoginColors;
  onPress: (line: number) => void;
}

export function Settings({ settings, at, time, colors, onPress }: SettingsProps): ReactNode {
  const type = useType();
  const { tv, space } = useTv();
  const first = Math.max(0, windowStart(settings.length, at, TV.line.shown));
  const title = { fontSize: type.figure.size, lineHeight: type.figure.line, color: colors.ink };
  return (
    <View
      testID="tv-settings"
      style={{ flex: 1, paddingVertical: tv.safe.y, flexDirection: "column", alignItems: "center", gap: space.xl, backgroundColor: colors.ground }}
    >
      <View style={{ width: tv.row, flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ ...title, fontWeight: WEIGHT.semibold }}>Settings</Text>
        <Text style={title}>{time}</Text>
      </View>
      <View style={{ width: tv.line.width, flexDirection: "column", gap: tv.line.gap }}>
        {settings.slice(first, first + TV.line.shown).map((setting, offset) => (
          <Line key={setting.id} setting={setting} lit={first + offset === at} colors={colors} onPress={() => onPress(first + offset)} />
        ))}
      </View>
    </View>
  );
}

function Line({ setting, lit, colors, onPress }: { setting: TvSetting; lit: boolean; colors: LoginColors; onPress: () => void }): ReactNode {
  const type = useType();
  const { tv, space, tall } = useTv();
  const words = { fontSize: type.body.size, lineHeight: type.body.line };
  const changes = lit && setting.acts;
  return (
    <View
      testID={`tv-setting-${setting.id}`}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${setting.name}, ${setting.words}`}
      accessibilityState={{ selected: lit }}
      style={{
        height: tall(tv.line.height),
        paddingHorizontal: space.page,
        borderRadius: tv.tile.radius,
        flexDirection: "row",
        alignItems: "center",
        gap: space.m,
        backgroundColor: setting.acts ? colors.button : CLEAR,
      }}
    >
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ ...words, fontWeight: WEIGHT.semibold, color: colors.ink }}>
          {setting.name}
        </Text>
      </View>
      {changes && !setting.asks ? <Svg markup={CHEVRON_LEFT} size={tv.system.glyph} color={colors.muted} /> : null}
      <View style={{ flexShrink: 1 }}>
        <Text style={{ ...words, color: lit ? colors.ink : colors.muted }}>{setting.words}</Text>
      </View>
      {changes ? <Svg markup={CHEVRON_RIGHT} size={tv.system.glyph} color={colors.muted} /> : null}
      {lit ? <Ring radius={tv.tile.radius} colors={colors} /> : null}
    </View>
  );
}
