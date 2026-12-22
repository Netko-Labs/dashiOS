/**
 * Keep Awake's page in Control Center is its menu (M5, decisions.md D1190; the typographer's
 * mock-control-center): the menu's list (lib/list.tsx), the back button in the disc's place, its rows at the
 * page's pitch (34) on the panel's glass, a hanging tick and one edge for the words; about 450 points where the
 * caffeine frame's cards took 600. Control Center's keys walk it as any page (page-stops.ts): ↑ ↓ from the
 * head's switch down to Keep Awake Settings…, Space or Return presses the row, the switch or the lid's row.
 * Choosing a length leaves the page open, on its new tick.
 */

import { GlyphButton, MENU, MenuRow, pill, useControlColors } from "@dashios/ui";
import { View } from "@mirinjs/metal";
import { type ReactNode, useEffect, useState, useSyncExternalStore } from "react";
import { CHEVRON_LEFT } from "../control-center/glyphs.ts";
import { PageBody } from "../control-center/page-parts.tsx";
import { usePageKey } from "../control-center/page-stops.ts";
import { formatTime, useClockPrefs } from "../shared/time/index.ts";
import { lengthChoices } from "./choices.ts";
import { useCountdownNow } from "./countdown.ts";
import { KeepAwakeHead, KeepAwakeRows, type KeyedOf, type RowExtra } from "./lib/list.tsx";
import type { KeepAwakeSource } from "./types.ts";

/** The page's measures: rows 34 (the menu's at the page's pitch), the head's ring round a 32 control. */
export const KEEP_AWAKE_PAGE = { row: 34, head: 32 } as const;

/** Something the page's keys reach: its ring, and where it is drawn. */
function Keyed({ id, run, radius, children }: { id: string; run: () => void; radius: number; children: ReactNode }) {
  const colors = useControlColors();
  const key = usePageKey(id, run);
  return (
    <View onLayout={key.onLayout} focusRingShown={key.focused} style={{ borderRadius: radius, focusRingColor: colors.focus }}>
      {children}
    </View>
  );
}

/** A row of the menu's list at the page's pitch: lit under the pointer, ringed by the keys. */
function PageRow({ id, label, extra, run }: { id: string; label: string; extra: RowExtra; run: () => void }) {
  const [over, setOver] = useState(false);
  return (
    <Keyed id={id} run={run} radius={MENU.rowRadius}>
      <MenuRow
        testID={id}
        label={label}
        ticks={extra.ticks ?? false}
        {...(extra.checked !== undefined ? { checked: extra.checked } : {})}
        {...(extra.detail ? { detail: extra.detail } : {})}
        height={KEEP_AWAKE_PAGE.row}
        lit={over}
        onHoverChange={setOver}
        onPress={run}
      />
    </Keyed>
  );
}

const keyed: KeyedOf = (id, run, node) => (
  <Keyed key={id} id={id} run={run} radius={pill(KEEP_AWAKE_PAGE.head)}>
    {node}
  </Keyed>
);

export function KeepAwakePage({ source, onBack }: { source: KeepAwakeSource; onBack: () => void }) {
  const snapshot = useSyncExternalStore(source.subscribe, source.getSnapshot);
  const now = useCountdownNow(snapshot.until);
  const clock = useClockPrefs();
  const apps = source.apps();
  const { actions } = source;
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as the page opens: Helium's downloads, for their row.
  useEffect(() => source.refresh(), []);
  const choices = lengthChoices(snapshot, (at) => formatTime(new Date(at), clock));
  const runs = new Map<string, () => void>([
    ...choices.map((choice): [string, () => void] => [`keep-awake-page-length:${choice.key}`, () => actions.turnOn(choice.until(Date.now()))]),
    ["keep-awake-page-allow-sleep", actions.allowSleep],
    ["keep-awake-page-settings", actions.settings],
  ]);
  const row = (id: string, label: string, extra: RowExtra = {}): ReactNode => (
    <PageRow key={id} id={id} label={label} extra={extra} run={runs.get(id) ?? (() => {})} />
  );
  const back = (
    <Keyed id="keep-awake-page-back" run={onBack} radius={pill(KEEP_AWAKE_PAGE.head)}>
      <GlyphButton testID="keep-awake-page-back" glyph={CHEVRON_LEFT} label="Back" quiet focusable={false} onPress={onBack} />
    </Keyed>
  );
  return (
    <>
      <KeepAwakeHead
        id="keep-awake-page"
        lead={back}
        snapshot={snapshot}
        now={now}
        apps={apps}
        onSwitch={(on) => (on ? actions.turnOn(null) : actions.turnOff())}
        keyed={keyed}
      />
      <PageBody testID="keep-awake-page">
        <View style={{ flexDirection: "column" }}>
          <KeepAwakeRows
            id="keep-awake-page"
            snapshot={snapshot}
            apps={apps}
            choices={choices}
            onLid={actions.setLid}
            row={row}
            rowHeight={KEEP_AWAKE_PAGE.row}
            keyed={keyed}
          />
        </View>
      </PageBody>
    </>
  );
}
