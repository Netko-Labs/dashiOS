/**
 * Keep Awake's list, drawn the same in its menu under the bar's glyph and on its Control Center page (M5,
 * decisions.md D1190; the typographer's mock-control-center: "the page is the menu"): the head (a lead, "Keep
 * Awake", what it is doing, the switch); "For how long" (choices.ts; off, the same rows turn it on) with a
 * hanging tick and one edge for the words; on a laptop the lid's row with its switch and, on battery, the
 * guards' line; the apps keeping it awake with Allow Sleep; Keep Awake Settings…. The host draws each row it
 * can press (`row`) and frames the head's switch and the lid's row (`keyed`): the menu lights them from its own
 * keys, the page from Control Center's.
 */

import { MENU, MenuLine, SPACE, Switch, TYPE, useColors, WEIGHT } from "@dashios/ui";
import { Svg, Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { batteryGlyph } from "../../glyphs.ts";
import { AppIcon, iconPath } from "../../shared/apps/index.ts";
import type { LengthChoice } from "../choices.ts";
import { LAPTOP } from "../glyphs.ts";
import type { HoldingApp, KeepAwakeSnapshot } from "../types.ts";
import { batteryLine, lidLine, stateLine } from "../words.ts";

/** The list's measures: an app's icon 16, the lid's glyph 16, the battery's 14. */
export const KEEP_AWAKE_LIST = { icon: 16, glyph: 16, battery: 14 } as const;

/** What a row may say beside its words: a detail at its right ("until 3:24 PM"), its tick. */
export interface RowExtra {
  detail?: string | null;
  checked?: boolean;
  ticks?: boolean;
}

/** How the host draws a row it can press, by its id. */
export type RowOf = (id: string, label: string, extra?: RowExtra) => ReactNode;

/** How the host frames something its keys reach that isn't a row (the head's switch, the lid's row): `run` is what Space does. */
export type KeyedOf = (id: string, run: () => void, node: ReactNode) => ReactNode;

/** The menu frames nothing: its keys walk the rows alone. */
export const UNKEYED: KeyedOf = (_id, _run, node) => node;

/** A section's name over its rows ("For how long"), on the ticks' edge. */
function Section({ children }: { children: string }) {
  const colors = useColors();
  return (
    <View style={{ paddingHorizontal: MENU.inset, paddingTop: SPACE.xs, paddingBottom: SPACE.xxs }}>
      <Text style={{ fontSize: TYPE.caption.size, fontWeight: WEIGHT.semibold, color: colors.textMuted }}>{children}</Text>
    </View>
  );
}

/** The head: `lead` (the menu's disc, the page's back), "Keep Awake" over what it is doing, and its switch. */
export function KeepAwakeHead(props: {
  id: string;
  lead: ReactNode;
  snapshot: KeepAwakeSnapshot;
  now: number;
  apps: readonly HoldingApp[];
  onSwitch: (on: boolean) => void;
  keyed?: KeyedOf;
}) {
  const { id, lead, snapshot, now, apps, onSwitch, keyed = UNKEYED } = props;
  const colors = useColors();
  const names = apps.map((app) => app.name);
  return (
    <View testID={`${id}-header`} style={{ flexDirection: "row", alignItems: "center", gap: SPACE.m, paddingHorizontal: MENU.inset, paddingVertical: SPACE.s }}>
      {lead}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontSize: TYPE.body.size, fontWeight: WEIGHT.semibold, color: colors.text }}>
          Keep Awake
        </Text>
        <View testID={`${id}-state`}>
          <Text numberOfLines={1} style={{ fontSize: TYPE.panel.detail.size, color: colors.textMuted }}>
            {stateLine(snapshot, now, names)}
          </Text>
        </View>
      </View>
      {keyed(
        `${id}-switch`,
        () => onSwitch(!snapshot.on),
        <Switch testID={`${id}-switch`} on={snapshot.on} label="Keep Awake" focusable={keyed === UNKEYED} onChange={onSwitch} />,
      )}
    </View>
  );
}

/**
 * "Keep working with the lid closed", its switch, its line, and on battery the guards' line under the whole row.
 * The laptop sits in the tick column, so the words start on the length rows' edge (MENU's tick and its gap).
 */
function LidRow({ id, snapshot, onLid, focusable }: { id: string; snapshot: KeepAwakeSnapshot; onLid: (on: boolean) => void; focusable: boolean }) {
  const colors = useColors();
  const { lid, settings } = snapshot;
  const on = settings.lid && !lid.refused;
  return (
    <View testID={`${id}-lid`} style={{ paddingLeft: MENU.inset - SPACE.xs, paddingRight: MENU.inset, paddingVertical: SPACE.xs, gap: SPACE.xxs }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: MENU.tickGap }}>
        <Svg markup={LAPTOP} size={KEEP_AWAKE_LIST.glyph} color={colors.textMuted} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ fontSize: TYPE.body.size, fontWeight: WEIGHT.semibold, color: colors.text }}>
            Keep working with the lid closed
          </Text>
          <View testID={`${id}-lid-line`}>
            <Text numberOfLines={1} style={{ fontSize: TYPE.panel.detail.size, color: colors.textMuted }}>
              {lidLine(on, lid.refused)}
            </Text>
          </View>
        </View>
        <Switch testID={`${id}-lid-switch`} on={on} label="Keep working with the lid closed" disabled={lid.refused} focusable={focusable} onChange={onLid} />
      </View>
      {on && snapshot.onBattery && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: MENU.tickGap }}>
          <View style={{ width: KEEP_AWAKE_LIST.glyph }} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.s, flexShrink: 1, minWidth: 0 }}>
            <Svg markup={batteryGlyph(50, false)} width={KEEP_AWAKE_LIST.battery} height={KEEP_AWAKE_LIST.battery / 2} color={colors.textMuted} />
            <View testID={`${id}-battery-line`} style={{ flexShrink: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ fontSize: TYPE.caption.size, color: colors.textMuted }}>
                {batteryLine(settings.limit)}
              </Text>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

/** An app holding it awake: its icon in the tick column, its name and its reason. Only says; Allow Sleep is the row under them. */
function AppRow({ id, app, height }: { id: string; app: HoldingApp; height: number }) {
  const colors = useColors();
  return (
    <View
      testID={`${id}-app:${app.name}`}
      style={{ flexDirection: "row", alignItems: "center", gap: MENU.tickGap, height, paddingLeft: MENU.inset - SPACE.xs, paddingRight: MENU.inset }}
    >
      <AppIcon source={app.icon ?? iconPath("generic")} style={{ width: KEEP_AWAKE_LIST.icon, height: KEEP_AWAKE_LIST.icon }} />
      <View style={{ flexDirection: "row", alignItems: "center", flexShrink: 1, minWidth: 0 }}>
        <View style={{ flexShrink: 0 }}>
          <Text numberOfLines={1} style={{ fontSize: TYPE.body.size, color: colors.text }}>
            {app.name}
          </Text>
        </View>
        {app.reason ? (
          <View style={{ flexShrink: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontSize: TYPE.body.size, color: colors.textMuted }}>
              {` · ${app.reason}`}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** Everything under the head, in the menu's order; `rowHeight` is the host's row (the menu's 26, the page's 34). */
export function KeepAwakeRows(props: {
  id: string;
  snapshot: KeepAwakeSnapshot;
  apps: readonly HoldingApp[];
  choices: readonly LengthChoice[];
  onLid: (on: boolean) => void;
  row: RowOf;
  rowHeight: number;
  keyed?: KeyedOf;
}) {
  const { id, snapshot, apps, choices, onLid, row, rowHeight, keyed = UNKEYED } = props;
  const lidOn = snapshot.settings.lid && !snapshot.lid.refused;
  return (
    <>
      <MenuLine />
      <Section>{snapshot.on ? "For how long" : "Turn it on"}</Section>
      {choices.map((choice) => row(`${id}-length:${choice.key}`, choice.label, { detail: choice.detail, checked: choice.checked, ticks: true }))}
      {snapshot.lid.present && (
        <>
          <MenuLine />
          {keyed(`${id}-lid`, () => onLid(!lidOn), <LidRow id={id} snapshot={snapshot} onLid={onLid} focusable={keyed === UNKEYED} />)}
        </>
      )}
      {apps.length > 0 && (
        <>
          <MenuLine />
          <Section>Apps keeping it awake</Section>
          {apps.map((app) => (
            <AppRow key={app.name} id={id} app={app} height={rowHeight} />
          ))}
          {row(`${id}-allow-sleep`, "Allow Sleep", { ticks: true })}
        </>
      )}
      <MenuLine />
      {row(`${id}-settings`, "Keep Awake Settings…")}
    </>
  );
}
