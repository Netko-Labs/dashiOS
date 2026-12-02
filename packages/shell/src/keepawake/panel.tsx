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

import { CLEAR, Frosted, MENU, MenuRow, ON_COLOUR, pill, SHADOW, SPACE, toneOf, useColors, useControlColors, useDark } from "@dashi/ui";
import { Svg, useWindowGlass, View } from "@mirinjs/metal";
import { type ReactNode, useState } from "react";
import { paneColour } from "../shared/settings/index.ts";
import { formatTime, useClockPrefs } from "../shared/time/index.ts";
import { type LengthChoice, lengthChoices } from "./choices.ts";
import { useCountdownNow } from "./countdown.ts";
import { beanGlyph } from "./glyphs.ts";
import { KEEP_AWAKE_LIST, KeepAwakeHead, KeepAwakeRows } from "./lib/list.tsx";
import type { HoldingApp, KeepAwakeActions, KeepAwakeSnapshot } from "./types.ts";

/** 304 wide (the design's); the header's disc 28 with a 16 bean; an app's icon 16; the lid's glyph 16, the battery's 14. */
export const KEEP_AWAKE_PANEL = { width: 304, disc: 28, bean: 16, ...KEEP_AWAKE_LIST } as const;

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

/** The header's lead: the bean on its disc, Battery & power's green under white while on, the quiet knob while off. */
function Disc({ on }: { on: boolean }) {
  const panel = useControlColors();
  const green = toneOf(paneColour("battery"), useDark()).tile;
  return (
    <View
      testID={on ? "keep-awake-disc-on" : "keep-awake-disc"}
      style={{
        width: KEEP_AWAKE_PANEL.disc,
        height: KEEP_AWAKE_PANEL.disc,
        borderRadius: pill(KEEP_AWAKE_PANEL.disc),
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: on ? green : panel.well,
      }}
    >
      <Svg markup={beanGlyph(on)} size={KEEP_AWAKE_PANEL.bean} color={on ? ON_COLOUR : panel.offInk} />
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
      <KeepAwakeHead
        id="keep-awake"
        lead={<Disc on={snapshot.on} />}
        snapshot={snapshot}
        now={now}
        apps={apps}
        onSwitch={(on) => (on ? actions.turnOn(null) : actions.turnOff())}
      />
      <KeepAwakeRows id="keep-awake" snapshot={snapshot} apps={apps} choices={choices} onLid={actions.setLid} row={row} rowHeight={MENU.row} />
    </Frosted>
  );
}
