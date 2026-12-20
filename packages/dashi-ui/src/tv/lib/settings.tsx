/**
 * The TV's settings (docs/tv/design.md, "Settings"): the sections down the left, the lines of the one chosen on the
 * right, six at a time. Up and Down go along the column the ring is in, Right goes into a section and Back comes out;
 * in the lines Left and Right change the one the ring is on (settings-scenes.ts).
 */

import { Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { type LoginColors, OPACITY, useType, WEIGHT } from "../../theme/index.ts";
import type { TvSetting, TvSettingsSection } from "../types.ts";
import { TV, windowStart } from "./measures.ts";
import { SectionLine, SettingLine } from "./setting-line.tsx";
import type { SettingsAt } from "./settings-scenes.ts";
import { useTv } from "./unit.tsx";

export interface SettingsProps {
  sections: readonly TvSettingsSection[];
  at: SettingsAt;
  time: string;
  colors: LoginColors;
  onSection: (section: number) => void;
  onLine: (section: number, line: number) => void;
}

const FOOT_SECTIONS = "Up and Down choose a section · Right goes into it";
const FOOT_BACK = "Back goes to the sections";

/** What the foot says the line with the ring does: only what it does. */
export function footFor(line: TvSetting | undefined): string {
  if (!line?.acts) return FOOT_BACK;
  if (line.opens) return `Center opens it · ${FOOT_BACK}`;
  if (line.asks) return `Center changes it · ${FOOT_BACK}`;
  return `Left and Right change it · ${FOOT_BACK}`;
}

export function Settings({ sections, at, time, colors, onSection, onLine }: SettingsProps): ReactNode {
  const type = useType();
  const { tv, space } = useTv();
  const title = { fontSize: type.figure.size, lineHeight: type.figure.line, color: colors.ink };
  const shown = sections[at.section];
  return (
    <View
      testID="tv-settings"
      style={{ flex: 1, paddingVertical: tv.safe.y, flexDirection: "column", alignItems: "center", gap: space.xl, backgroundColor: colors.ground }}
    >
      <View style={{ width: tv.row + tv.safe.x, flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ ...title, fontWeight: WEIGHT.semibold }}>Settings</Text>
        <Text style={title}>{time}</Text>
      </View>
      <View style={{ flex: 1, width: tv.row + tv.safe.x, flexDirection: "row", gap: space.xl }}>
        <View testID="tv-sections" style={{ width: tv.settings.column, flexDirection: "column", gap: tv.line.gap }}>
          {sections.map((section, index) => (
            <SectionLine
              key={section.id}
              section={section}
              lit={index === at.section}
              ringed={!at.inLines && index === at.section}
              colors={colors}
              onPress={() => onSection(index)}
            />
          ))}
        </View>
        {shown ? <Lines section={shown} index={at.section} at={at} colors={colors} onLine={onLine} /> : null}
      </View>
      <Text style={{ fontSize: type.caption.size, lineHeight: type.caption.line, color: colors.muted }}>
        {at.inLines ? footFor(shown?.lines[at.line]) : FOOT_SECTIONS}
      </Text>
    </View>
  );
}

/** The chosen section's lines, six at a time round the ring; quieter while the ring is in the sections. */
function Lines(props: { section: TvSettingsSection; index: number; at: SettingsAt; colors: LoginColors; onLine: SettingsProps["onLine"] }): ReactNode {
  const { section, index, at, colors, onLine } = props;
  const type = useType();
  const { tv } = useTv();
  const { lines } = section;
  const first = Math.max(0, windowStart(lines.length, at.inLines ? at.line : 0, TV.settings.shown));
  return (
    <View testID={`tv-lines-${section.id}`} style={{ flex: 1, flexDirection: "column", gap: tv.line.gap, opacity: at.inLines ? 1 : OPACITY.soft }}>
      <Text style={{ fontSize: type.title.size, lineHeight: type.title.line, fontWeight: WEIGHT.semibold, color: colors.ink }}>{section.title}</Text>
      {lines.length === 0 ? <Text style={{ fontSize: type.body.size, lineHeight: type.body.line, color: colors.muted }}>{section.empty ?? ""}</Text> : null}
      {lines.slice(first, first + TV.settings.shown).map((setting, offset) => (
        <SettingLine
          key={setting.id}
          setting={setting}
          lit={at.inLines && first + offset === at.line}
          colors={colors}
          onPress={() => onLine(index, first + offset)}
        />
      ))}
    </View>
  );
}
