/**
 * Keep Awake's menu under its bean (the design's menu-light.png and
 * menu-dark.png), in a bar menu's dress (regular glass, radius 10, the kit's
 * rows): the header (the bean on its disc, "Keep Awake", what it does, the
 * switch); for how long (choices.ts; off, the same rows turn it on); on a
 * laptop, "Keep working with the lid closed" with its switch and line, and on
 * battery the guards' line under it; the apps keeping it awake with Allow
 * Sleep, only while one holds; Keep Awake Settings…. ↑ ↓ light a row, Return
 * or Space choose it, Esc closes; choosing a row closes the menu, a switch
 * leaves it open.
 *
 * Its colours (D915): the disc is Battery & power's green under a white bean
 * while on (the tile tone by day, the deep glyph tone by night, as Control
 * Center's knob, CC-1) and the quiet knob while off; the switches, a ticked
 * row and a lit row are the accent (CO-2); words are the text and the sub.
 */

import {
  CLEAR,
  Frosted,
  MENU,
  MenuLine,
  MenuRow,
  ON_COLOUR,
  pill,
  SHADOW,
  SPACE,
  Switch,
  TYPE,
  toneOf,
  useColors,
  useControlColors,
  useDark,
  WEIGHT,
} from "@dashi/ui";
import { Svg, Text, useWindowGlass, View } from "@mirinjs/metal";
import { type ReactNode, useState } from "react";
import { batteryGlyph } from "../glyphs.ts";
import { AppIcon, iconPath } from "../shared/apps/index.ts";
import { paneColour } from "../shared/settings/index.ts";
import { formatTime, useClockPrefs } from "../shared/time/index.ts";
import { type LengthChoice, lengthChoices } from "./choices.ts";
import { useCountdownNow } from "./countdown.ts";
import { beanGlyph, LAPTOP } from "./glyphs.ts";
import type { HoldingApp, KeepAwakeActions, KeepAwakeSnapshot } from "./types.ts";
import { batteryLine, lidLine, stateLine } from "./words.ts";

/** 304 wide (the design's); the header's disc 28 with a 16 bean; an app's icon 16; the lid's glyph 16, the battery's 14. */
export const KEEP_AWAKE_PANEL = { width: 304, disc: 28, bean: 16, icon: 16, glyph: 16, battery: 14 } as const;

export interface KeepAwakePanelProps {
  snapshot: KeepAwakeSnapshot;
  apps: readonly HoldingApp[];
  actions: KeepAwakeActions;
  /** The panel's right edge, in screen points (the bean's). */
  right: number;
  onClose: () => void;
  onEscape: () => void;
}

/** A row the keys can light and choose. */
interface Pickable {
  id: string;
  run: () => void;
}

function Header({ snapshot, now, apps, onSwitch }: { snapshot: KeepAwakeSnapshot; now: number; apps: readonly HoldingApp[]; onSwitch: (on: boolean) => void }) {
  const colors = useColors();
  const panel = useControlColors();
  const green = toneOf(paneColour("battery"), useDark()).tile;
  const { on } = snapshot;
  return (
    <View
      testID="keep-awake-header"
      style={{ flexDirection: "row", alignItems: "center", gap: SPACE.m, paddingHorizontal: MENU.inset, paddingVertical: SPACE.s }}
    >
      <View
        testID={on ? "keep-awake-disc-on" : "keep-awake-disc"}
        style={{
          width: KEEP_AWAKE_PANEL.disc,
          height: KEEP_AWAKE_PANEL.disc,
          borderRadius: pill(KEEP_AWAKE_PANEL.disc),
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: on ? green : panel.knobOff,
        }}
      >
        <Svg markup={beanGlyph(on)} size={KEEP_AWAKE_PANEL.bean} color={on ? ON_COLOUR : panel.offInk} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontSize: TYPE.body.size, fontWeight: WEIGHT.semibold, color: colors.text }}>
          Keep Awake
        </Text>
        <View testID="keep-awake-state">
          <Text numberOfLines={1} style={{ fontSize: TYPE.panel.detail.size, color: colors.textMuted }}>
            {stateLine(
              snapshot,
              now,
              apps.map((app) => app.name),
            )}
          </Text>
        </View>
      </View>
      <Switch testID="keep-awake-switch" on={on} label="Keep Awake" onChange={onSwitch} />
    </View>
  );
}

/** A section's name over its rows ("For how long"). */
function Section({ children }: { children: string }) {
  const colors = useColors();
  return (
    <View style={{ paddingHorizontal: MENU.inset, paddingTop: SPACE.xs, paddingBottom: SPACE.xxs }}>
      <Text style={{ fontSize: TYPE.caption.size, fontWeight: WEIGHT.semibold, color: colors.textMuted }}>{children}</Text>
    </View>
  );
}

/**
 * "Keep working with the lid closed", its switch, its line, and on battery the guards' line under the whole row.
 * The laptop sits in the tick column, so the words start on the length rows' edge (MENU's tick and its gap).
 */
function LidRow({ snapshot, onLid }: { snapshot: KeepAwakeSnapshot; onLid: (on: boolean) => void }) {
  const colors = useColors();
  const { lid, settings } = snapshot;
  const on = settings.lid && !lid.refused;
  return (
    <View testID="keep-awake-lid" style={{ paddingLeft: MENU.inset - SPACE.xs, paddingRight: MENU.inset, paddingVertical: SPACE.xs, gap: SPACE.xxs }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: MENU.tickGap }}>
        <Svg markup={LAPTOP} size={KEEP_AWAKE_PANEL.glyph} color={colors.textMuted} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ fontSize: TYPE.body.size, fontWeight: WEIGHT.semibold, color: colors.text }}>
            Keep working with the lid closed
          </Text>
          <View testID="keep-awake-lid-line">
            <Text numberOfLines={1} style={{ fontSize: TYPE.panel.detail.size, color: colors.textMuted }}>
              {lidLine(on, lid.refused)}
            </Text>
          </View>
        </View>
        <Switch testID="keep-awake-lid-switch" on={on} label="Keep working with the lid closed" disabled={lid.refused} onChange={onLid} />
      </View>
      {on && snapshot.onBattery && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: MENU.tickGap }}>
          <View style={{ width: KEEP_AWAKE_PANEL.glyph }} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.s, flexShrink: 1, minWidth: 0 }}>
            <Svg markup={batteryGlyph(50, false)} width={KEEP_AWAKE_PANEL.battery} height={KEEP_AWAKE_PANEL.battery / 2} color={colors.textMuted} />
            <View testID="keep-awake-battery-line" style={{ flexShrink: 1, minWidth: 0 }}>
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
function AppRow({ app }: { app: HoldingApp }) {
  const colors = useColors();
  return (
    <View
      testID={`keep-awake-app:${app.name}`}
      style={{ flexDirection: "row", alignItems: "center", gap: MENU.tickGap, height: MENU.row, paddingLeft: MENU.inset - SPACE.xs, paddingRight: MENU.inset }}
    >
      <AppIcon source={app.icon ?? iconPath("generic")} style={{ width: KEEP_AWAKE_PANEL.icon, height: KEEP_AWAKE_PANEL.icon }} />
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

/** The rows the keys walk, in order: the lengths, Allow Sleep, Settings. A length is counted from when it is chosen. */
function pickables(choices: readonly LengthChoice[], props: KeepAwakePanelProps): Pickable[] {
  const { actions, apps, onClose } = props;
  const close = (run: () => void) => () => {
    onClose();
    run();
  };
  return [
    ...choices.map((choice) => ({ id: `keep-awake-length:${choice.key}`, run: close(() => actions.turnOn(choice.until(Date.now()))) })),
    ...(apps.length > 0 ? [{ id: "keep-awake-allow-sleep", run: close(actions.allowSleep) }] : []),
    { id: "keep-awake-settings", run: close(actions.settings) },
  ];
}

export function KeepAwakePanel(props: KeepAwakePanelProps) {
  const { snapshot, apps, actions, right, onEscape } = props;
  const colors = useColors();
  const glass = useWindowGlass().available;
  const now = useCountdownNow(snapshot.until);
  const clock = useClockPrefs();
  const [lit, setLit] = useState<string | null>(null);
  const choices = lengthChoices(snapshot, (at) => formatTime(new Date(at), clock));
  const rows = pickables(choices, props);
  const step = (by: 1 | -1) => {
    const at = rows.findIndex((each) => each.id === lit);
    const next = at < 0 ? (by > 0 ? 0 : rows.length - 1) : (at + by + rows.length) % rows.length;
    setLit(rows[next]?.id ?? null);
  };
  const row = (id: string, label: string, extra: { detail?: string | null; checked?: boolean; ticks?: boolean } = {}): ReactNode => (
    <MenuRow
      key={id}
      testID={id}
      label={label}
      ticks={extra.ticks ?? false}
      {...(extra.checked !== undefined ? { checked: extra.checked } : {})}
      {...(extra.detail ? { detail: extra.detail } : {})}
      lit={lit === id}
      onHoverChange={(over) => setLit((current) => (over ? id : current === id ? null : current))}
      onPress={() => rows.find((each) => each.id === id)?.run()}
    />
  );
  return (
    <Frosted
      level="regular"
      occlude
      testID="keep-awake-panel"
      accessibilityRole="menu"
      onWindowKeyDown={(event) => {
        if (event.key === "escape") onEscape();
        else if (event.key === "down" || event.key === "up") step(event.key === "down" ? 1 : -1);
        else if ((event.key === "enter" || event.key === "space") && lit) rows.find((each) => each.id === lit)?.run();
      }}
      style={{
        position: "absolute",
        top: SPACE.xs,
        left: Math.max(SPACE.m, right - KEEP_AWAKE_PANEL.width),
        width: KEEP_AWAKE_PANEL.width,
        flexDirection: "column",
        padding: MENU.padding,
        borderRadius: MENU.radius,
        borderWidth: MENU.edge,
        borderColor: glass ? CLEAR : colors.menuEdge,
        shadow: SHADOW.xl,
      }}
    >
      <Header snapshot={snapshot} now={now} apps={apps} onSwitch={(on) => (on ? actions.turnOn(null) : actions.turnOff())} />
      <MenuLine />
      <Section>{snapshot.on ? "For how long" : "Turn it on"}</Section>
      {choices.map((choice) => row(`keep-awake-length:${choice.key}`, choice.label, { detail: choice.detail, checked: choice.checked, ticks: true }))}
      {snapshot.lid.present && (
        <>
          <MenuLine />
          <LidRow snapshot={snapshot} onLid={actions.setLid} />
        </>
      )}
      {apps.length > 0 && (
        <>
          <MenuLine />
          <Section>Apps keeping it awake</Section>
          {apps.map((app) => (
            <AppRow key={app.name} app={app} />
          ))}
          {row("keep-awake-allow-sleep", "Allow Sleep", { ticks: true })}
        </>
      )}
      <MenuLine />
      {row("keep-awake-settings", "Keep Awake Settings…")}
    </Frosted>
  );
}
