/**
 * A tile's page in the Caffeine frames' dress (caffeine/control-center.png, "Its page"; D1002): a plain head (back,
 * the name 15 SemiBold, the switch), what it is doing beside a 44 disc, and its choices in cards of the tiles' ground,
 * 18 round, their rows 34 under hairlines: a choice is a radio (the accent's when chosen, CO-2), a line leads with a
 * 16 glyph or icon, an action is the accent's ink; the foot is one small panel Button in the middle. Keep Awake's page
 * is built from these; the other pages keep the tile dress (page-parts.tsx) until the frames draw them.
 */

import {
  BUTTON,
  Button,
  GLASS,
  GlyphButton,
  glassFill,
  ON_COLOUR,
  pill,
  RadioMark,
  SPACE,
  Switch,
  TILE,
  TYPE,
  tileGround,
  useColors,
  useControlColors,
  useDark,
  useOnGlass,
  WEIGHT,
} from "@dashi/ui";
import { Svg, Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { AppIcon } from "../shared/apps/index.ts";
import { CHEVRON_LEFT } from "./glyphs.ts";
import { usePageKey } from "./page-stops.ts";

/** The dress's measures: the head 32, the status disc 44 with a 22 glyph, rows 34 with a 16 radio, glyph or icon. */
export const PAGE_GROUP = { head: 32, disc: 44, discGlyph: 22, row: 34, glyph: 16, guard: 13 } as const;

/** The head's on and off, which the page's keys reach. */
function HeadOnOff({ testID, label, toggle }: { testID: string; label: string; toggle: { on: boolean; onChange: (on: boolean) => void } }) {
  const colors = useControlColors();
  const key = usePageKey(testID, () => toggle.onChange(!toggle.on));
  return (
    <View onLayout={key.onLayout} focusRingShown={key.focused} style={{ borderRadius: pill(PAGE_GROUP.head), focusRingColor: colors.focus }}>
      <Switch testID={testID} on={toggle.on} label={label} focusable={false} onChange={toggle.onChange} />
    </View>
  );
}

/** The head: back, the page's name, its switch. */
export function GroupHead({
  testID,
  title,
  onBack,
  toggle,
}: {
  testID: string;
  title: string;
  onBack: () => void;
  toggle?: { on: boolean; onChange: (on: boolean) => void };
}) {
  const colors = useControlColors();
  const back = usePageKey(`${testID}-back`, onBack);
  return (
    <View testID={testID} style={{ height: PAGE_GROUP.head, flexDirection: "row", alignItems: "center", gap: SPACE.s, paddingRight: SPACE.xs }}>
      <View onLayout={back.onLayout} focusRingShown={back.focused} style={{ borderRadius: pill(PAGE_GROUP.head), focusRingColor: colors.focus }}>
        <GlyphButton testID={`${testID}-back`} glyph={CHEVRON_LEFT} label="Back" quiet focusable={false} onPress={onBack} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontSize: TYPE.heading.size, lineHeight: TYPE.heading.line, fontWeight: WEIGHT.semibold, color: colors.text }}>
          {title}
        </Text>
      </View>
      {toggle && <HeadOnOff testID={`${testID}-switch`} label={title} toggle={toggle} />}
    </View>
  );
}

/** What it is doing: a 44 disc (its colour when on, a well when off) beside a line 15 SemiBold and one in the sub. */
export function GroupStatus({ testID, glyph, fill, title, line }: { testID: string; glyph: string; fill: string | null; title: string; line: string }) {
  const colors = useControlColors();
  return (
    <View
      testID={testID}
      style={{ flexDirection: "row", alignItems: "center", gap: SPACE.inset, paddingHorizontal: SPACE.s, paddingTop: SPACE.xs, paddingBottom: SPACE.s }}
    >
      <View
        testID={`${testID}-disc`}
        style={{
          width: PAGE_GROUP.disc,
          height: PAGE_GROUP.disc,
          borderRadius: pill(PAGE_GROUP.disc),
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: fill ?? colors.well,
        }}
      >
        <Svg markup={glyph} size={PAGE_GROUP.discGlyph} color={fill ? ON_COLOUR : colors.offInk} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontSize: TYPE.heading.size, lineHeight: TYPE.heading.line, fontWeight: WEIGHT.semibold, color: colors.text }}>
          {title}
        </Text>
        <Text numberOfLines={1} style={{ fontSize: TYPE.panel.detail.size, lineHeight: TYPE.panel.detail.line, color: colors.muted }}>
          {line}
        </Text>
      </View>
    </View>
  );
}

/** A caption over a card ("For how long"). */
export function GroupCaption({ children }: { children: string }) {
  const colors = useControlColors();
  return (
    <View style={{ paddingHorizontal: SPACE.s, paddingTop: SPACE.xs }}>
      <Text style={{ fontSize: TYPE.panel.detail.size, fontWeight: WEIGHT.semibold, color: colors.muted }}>{children}</Text>
    </View>
  );
}

/** A card of rows on the tiles' ground, a hairline between two rows. */
/**
 * A page's card: a tile's ground; on glass by night, half its fill (the stripe's), so the accent's words on it (Allow
 * Sleep) hold 4.5:1: the floor can't darken the glass past its tint, and on the whole fill mauve's Dark tone met 4.26
 * at best (D1011). Off glass (the page in Settings) it keeps the tile's ground.
 */
export function GroupCard({ testID, children }: { testID?: string; children: ReactNode }) {
  const colors = useControlColors();
  const dark = useDark();
  const onGlass = useOnGlass() !== null;
  const night = dark && onGlass ? { backgroundColor: glassFill(true, -GLASS.fill.dark / 2) } : {};
  return (
    <View
      testID={testID}
      style={{ flexDirection: "column", borderRadius: TILE.radius, ...tileGround(colors), ...night, paddingVertical: SPACE.xxs, overflow: "hidden" }}
    >
      {children}
    </View>
  );
}

/** The hairline between two rows of a card. */
export function GroupLine() {
  const colors = useColors();
  return <View style={{ height: 1, backgroundColor: colors.separator }} />;
}

export interface GroupRowProps {
  testID: string;
  label: string;
  /** Words after the label in the sub (an app's reason: "Firefox · Playing video"). */
  why?: string | null;
  /** Words at the right in the sub ("until 11:05 AM", "lisbon"). */
  detail?: string | null;
  /** A choice: its radio, chosen or not; a chosen row's words are SemiBold. */
  chosen?: boolean;
  /** A 16 glyph in the sub, or an app's icon, before the words. */
  glyph?: string;
  icon?: string;
  /** An action's row ("Allow Sleep"): its words the accent's ink, SemiBold. */
  action?: boolean;
  onPress?: () => void;
}

/** One row of a card: a choice, a line, or an action; the page's keys reach it when it can be pressed. */
export function GroupRow({ testID, label, why, detail, chosen, glyph, icon, action = false, onPress }: GroupRowProps) {
  const colors = useControlColors();
  const { accentInk } = useColors();
  const key = usePageKey(testID, onPress);
  const strong = chosen === true || action;
  return (
    <View
      testID={testID}
      onLayout={key.onLayout}
      focusRingShown={key.focused}
      {...(onPress ? { onPress } : {})}
      accessibilityRole={onPress ? "button" : "text"}
      {...(chosen !== undefined ? { accessibilityState: { checked: chosen } } : {})}
      style={{
        minHeight: PAGE_GROUP.row,
        flexDirection: "row",
        alignItems: "center",
        gap: SPACE.gap,
        paddingHorizontal: SPACE.inset,
        focusRingColor: colors.focus,
      }}
    >
      {chosen !== undefined && <RadioMark chosen={chosen} />}
      {glyph !== undefined && <Svg markup={glyph} size={PAGE_GROUP.glyph} color={colors.muted} />}
      {icon !== undefined && <AppIcon source={icon} style={{ width: PAGE_GROUP.glyph, height: PAGE_GROUP.glyph }} />}
      <View style={{ flex: 1, flexDirection: "row", alignItems: "center", minWidth: 0, overflow: "hidden" }}>
        <View style={{ flexShrink: why ? 0 : 1, minWidth: 0 }}>
          <Text
            numberOfLines={1}
            style={{ fontSize: TYPE.panel.body.size, ...(strong ? { fontWeight: WEIGHT.semibold } : {}), color: action ? accentInk : colors.text }}
          >
            {label}
          </Text>
        </View>
        {why ? (
          <View style={{ flexShrink: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontSize: TYPE.panel.body.size, color: colors.muted }}>
              {` · ${why}`}
            </Text>
          </View>
        ) : null}
      </View>
      {detail ? <Text style={{ fontSize: TYPE.panel.detail.size, color: colors.muted }}>{detail}</Text> : null}
    </View>
  );
}

/** A row with a two-line label and a switch at its right (Keep Awake's lid row), and a quiet line under it. */
export function GroupSwitchRow({
  testID,
  glyph,
  label,
  line,
  on,
  disabled = false,
  onChange,
  note,
}: {
  testID: string;
  glyph: string;
  label: string;
  line: string;
  on: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
  /** A line under the row: a 13 glyph and words in the sub (the guards' line). */
  note?: { glyph: string; words: string } | null;
}) {
  const colors = useControlColors();
  const key = usePageKey(testID, disabled ? undefined : () => onChange(!on));
  return (
    <View testID={testID} onLayout={key.onLayout} focusRingShown={key.focused} style={{ flexDirection: "column", focusRingColor: colors.focus }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.gap, paddingHorizontal: SPACE.inset, paddingVertical: SPACE.s }}>
        <Svg markup={glyph} size={PAGE_GROUP.glyph} color={colors.muted} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ fontSize: TYPE.panel.body.size, color: colors.text }}>
            {label}
          </Text>
          <Text numberOfLines={1} style={{ fontSize: TYPE.caption.size, lineHeight: TYPE.caption.line, color: colors.muted }}>
            {line}
          </Text>
        </View>
        <Switch testID={`${testID}-switch`} on={on} label={label} disabled={disabled} focusable={false} onChange={onChange} />
      </View>
      {note && (
        <View
          testID={`${testID}-note`}
          style={{ flexDirection: "row", alignItems: "center", gap: SPACE.inset, paddingHorizontal: SPACE.inset, paddingBottom: SPACE.m }}
        >
          <Svg markup={note.glyph} size={PAGE_GROUP.guard} color={colors.muted} />
          <Text numberOfLines={1} style={{ fontSize: TYPE.caption.size, color: colors.muted }}>
            {note.words}
          </Text>
        </View>
      )}
    </View>
  );
}

/** The page's foot: one small panel Button in the middle ("Keep Awake Settings…"), which the page's keys reach. */
export function GroupFoot({ testID, label, onPress }: { testID: string; label: string; onPress: () => void }) {
  const colors = useControlColors();
  const key = usePageKey(testID, onPress);
  return (
    <View style={{ flexDirection: "row", justifyContent: "center", paddingTop: SPACE.xs, paddingBottom: SPACE.xxs }}>
      <View onLayout={key.onLayout} focusRingShown={key.focused} style={{ borderRadius: pill(BUTTON.panel.smallHeight), focusRingColor: colors.focus }}>
        <Button testID={testID} look="panel" size="small" label={label} onPress={onPress} />
      </View>
    </View>
  );
}
