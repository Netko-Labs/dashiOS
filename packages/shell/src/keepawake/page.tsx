/**
 * Keep Awake's page in Control Center, as caffeine/control-center.png draws
 * it ("Its page"; D1002): the head (back, "Keep Awake", its switch), what it
 * is doing beside its disc (Battery & power's green when on, CC-1, D915),
 * then the menu's choices in cards: for how long as radios (the accent's,
 * CO-2), the lid row with its switch and, on battery, the guards' line; the
 * apps keeping it awake with Allow Sleep in the accent's ink; Keep Awake
 * Settings… in the middle of the foot.
 */

import { toneOf, useDark } from "@dashi/ui";
import { type ReactElement, useEffect, useSyncExternalStore } from "react";
import { GroupCaption, GroupCard, GroupFoot, GroupHead, GroupLine, GroupRow, GroupStatus, GroupSwitchRow } from "../control-center/page-groups.tsx";
import { PageBody } from "../control-center/page-parts.tsx";
import { batteryGlyph } from "../glyphs.ts";
import { paneColour } from "../shared/settings/index.ts";
import { formatTime, useClockPrefs } from "../shared/time/index.ts";
import { lengthChoices } from "./choices.ts";
import { useCountdownNow } from "./countdown.ts";
import { beanGlyph, LAPTOP } from "./glyphs.ts";
import type { HoldingApp, KeepAwakeSource } from "./types.ts";
import { batteryLine, lidLine, statusWords } from "./words.ts";

/** Rows with a line between each two, as a card draws them. */
const lined = <T,>(rows: readonly T[], each: (row: T, at: number) => ReactElement): ReactElement[] =>
  rows.flatMap((row, at) => (at === 0 ? [each(row, at)] : [<GroupLine key={`line:${at}`} />, each(row, at)]));

/** The apps keeping it awake, each with its reason, and Allow Sleep in the accent's ink. */
function AppsCard({ apps, onAllowSleep }: { apps: readonly HoldingApp[]; onAllowSleep: () => void }) {
  return (
    <>
      <GroupCaption>Apps keeping it awake</GroupCaption>
      <GroupCard testID="keep-awake-page-apps">
        {lined(
          [
            ...apps.map((app) => (
              <GroupRow key={app.name} testID={`keep-awake-page-app:${app.name}`} label={app.name} why={app.reason} {...(app.icon ? { icon: app.icon } : {})} />
            )),
            <GroupRow key="allow-sleep" testID="keep-awake-page-allow-sleep" label="Allow Sleep" action onPress={onAllowSleep} />,
          ],
          (row) => row,
        )}
      </GroupCard>
    </>
  );
}

export function KeepAwakePage({ source, onBack }: { source: KeepAwakeSource; onBack: () => void }) {
  const snapshot = useSyncExternalStore(source.subscribe, source.getSnapshot);
  const now = useCountdownNow(snapshot.until);
  const clock = useClockPrefs();
  const green = toneOf(paneColour("battery"), useDark()).tile;
  const apps = source.apps();
  const { actions } = source;
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as the page opens: Helium's downloads, for their row.
  useEffect(() => source.refresh(), []);
  const timeOf = (at: number) => formatTime(new Date(at), clock);
  const choices = lengthChoices(snapshot, timeOf);
  const status = statusWords(
    snapshot,
    now,
    apps.map((app) => app.name),
    timeOf,
  );
  const lidOn = snapshot.settings.lid && !snapshot.lid.refused;
  return (
    <>
      <GroupHead
        testID="keep-awake-page-header"
        title="Keep Awake"
        onBack={onBack}
        toggle={{ on: snapshot.on, onChange: (on) => (on ? actions.turnOn(null) : actions.turnOff()) }}
      />
      <PageBody testID="keep-awake-page">
        <GroupStatus testID="keep-awake-page-status" glyph={beanGlyph(snapshot.on)} fill={snapshot.on ? green : null} title={status.title} line={status.line} />
        <GroupCaption>{snapshot.on ? "For how long" : "Turn it on"}</GroupCaption>
        <GroupCard testID="keep-awake-page-lengths">
          {lined(choices, (choice) => (
            <GroupRow
              key={choice.key}
              testID={`keep-awake-page-length:${choice.key}`}
              label={choice.label}
              detail={choice.detail}
              chosen={choice.checked}
              onPress={() => actions.turnOn(choice.until(Date.now()))}
            />
          ))}
        </GroupCard>
        {snapshot.lid.present && (
          <GroupCard>
            <GroupSwitchRow
              testID="keep-awake-page-lid"
              glyph={LAPTOP}
              label="Keep working with the lid closed"
              line={lidLine(lidOn, snapshot.lid.refused)}
              on={lidOn}
              disabled={snapshot.lid.refused}
              onChange={actions.setLid}
              note={lidOn && snapshot.onBattery ? { glyph: batteryGlyph(50, false), words: batteryLine(snapshot.settings.limit) } : null}
            />
          </GroupCard>
        )}
        {apps.length > 0 && <AppsCard apps={apps} onAllowSleep={actions.allowSleep} />}
        <GroupFoot testID="keep-awake-page-settings" label="Keep Awake Settings…" onPress={actions.settings} />
      </PageBody>
    </>
  );
}
