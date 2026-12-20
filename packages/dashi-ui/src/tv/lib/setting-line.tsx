/** The settings' pieces (settings.tsx): a section's knob and its line in the column, a setting's line and its steps. */

import { Svg, Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { CHECK, CHEVRON_LEFT, CHEVRON_RIGHT, LOCK } from "../../glyphs.ts";
import { CLEAR, type LoginColors, ON_COLOUR, toneOf, useType, WEIGHT } from "../../theme/index.ts";
import type { TvSetting, TvSettingsSection } from "../types.ts";
import { Ring } from "./ring.tsx";
import { useTv } from "./unit.tsx";

/** A section's mark: its glyph, white, on its colour's tile, as the desktop's Settings panes wear them. */
function Knob({ section }: { section: TvSettingsSection }): ReactNode {
  const { tv } = useTv();
  const size = tv.settings.knob;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: tv.list.radius,
        backgroundColor: toneOf(section.colour, true).tile,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Svg markup={section.glyph} size={tv.system.glyph} color={ON_COLOUR} />
    </View>
  );
}

/** A section in the column: lit while it is the one shown, ringed while the ring is in the column. */
export function SectionLine(props: { section: TvSettingsSection; lit: boolean; ringed: boolean; colors: LoginColors; onPress: () => void }): ReactNode {
  const { section, lit, ringed, colors, onPress } = props;
  const type = useType();
  const { tv, space, tall } = useTv();
  return (
    <View
      testID={`tv-section-${section.id}`}
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityLabel={section.title}
      accessibilityState={{ selected: lit }}
      style={{
        height: tall(tv.settings.section),
        paddingHorizontal: space.m,
        borderRadius: tv.tile.radius,
        flexDirection: "row",
        alignItems: "center",
        gap: space.m,
        backgroundColor: lit ? colors.button : CLEAR,
      }}
    >
      <Knob section={section} />
      <View style={{ flex: 1 }}>
        <Text
          numberOfLines={1}
          style={{ fontSize: type.body.size, lineHeight: type.body.line, fontWeight: WEIGHT.semibold, color: lit ? colors.ink : colors.muted }}
        >
          {section.title}
        </Text>
      </View>
      {ringed ? <Ring radius={tv.tile.radius} colors={colors} /> : null}
    </View>
  );
}

/** A few choices under the line the ring is on, the one chosen lit. */
function Steps({ steps, chosen, colors }: { steps: readonly string[]; chosen: string; colors: LoginColors }): ReactNode {
  const type = useType();
  const { space, tv } = useTv();
  return (
    <View testID="tv-setting-steps" style={{ flexDirection: "row", gap: space.s, paddingLeft: space.page, paddingTop: space.xs }}>
      {steps.map((step) => (
        <View
          key={step}
          style={{
            paddingHorizontal: space.m,
            paddingVertical: space.xxs,
            borderRadius: tv.tile.radius,
            backgroundColor: step === chosen ? colors.buttonHeld : colors.button,
          }}
        >
          <Text
            style={{
              fontSize: type.caption.size,
              lineHeight: type.caption.line,
              fontWeight: WEIGHT.semibold,
              color: step === chosen ? colors.ink : colors.muted,
            }}
          >
            {step}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** A setting: its name (and a quieter note), what it is now, the chevrons that say Left and Right change it. */
export function SettingLine({ setting, lit, colors, onPress }: { setting: TvSetting; lit: boolean; colors: LoginColors; onPress: () => void }): ReactNode {
  const type = useType();
  const { tv, space, tall } = useTv();
  const words = { fontSize: type.body.size, lineHeight: type.body.line };
  const steps = lit && setting.acts && !setting.opens;
  return (
    <View style={{ flexDirection: "column" }}>
      <View
        testID={`tv-setting-${setting.id}`}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${setting.name}, ${setting.words}`}
        accessibilityState={{ selected: lit }}
        style={{
          minHeight: tall(tv.line.height),
          paddingHorizontal: space.page,
          paddingVertical: space.xxs,
          borderRadius: tv.tile.radius,
          flexDirection: "row",
          alignItems: "center",
          gap: space.m,
          backgroundColor: setting.acts ? colors.button : CLEAR,
        }}
      >
        {setting.mark ? <Svg markup={setting.mark === "check" ? CHECK : LOCK} size={tv.system.glyph} color={colors.muted} /> : null}
        <View style={{ flex: 1, flexDirection: "column" }}>
          <Text numberOfLines={1} style={{ ...words, fontWeight: WEIGHT.semibold, color: colors.ink }}>
            {setting.name}
          </Text>
          {setting.note ? (
            <Text numberOfLines={1} style={{ fontSize: type.caption.size, lineHeight: type.caption.line, color: colors.muted }}>
              {setting.note}
            </Text>
          ) : null}
        </View>
        {steps && !setting.asks ? <Svg markup={CHEVRON_LEFT} size={tv.system.glyph} color={colors.muted} /> : null}
        <View style={{ flexShrink: 1 }}>
          <Text numberOfLines={1} style={{ ...words, color: lit ? colors.ink : colors.muted }}>
            {setting.words}
          </Text>
        </View>
        {steps || setting.opens ? <Svg markup={CHEVRON_RIGHT} size={tv.system.glyph} color={colors.muted} /> : null}
        {lit ? <Ring radius={tv.tile.radius} colors={colors} /> : null}
      </View>
      {lit && setting.steps ? <Steps steps={setting.steps} chosen={setting.words} colors={colors} /> : null}
    </View>
  );
}
