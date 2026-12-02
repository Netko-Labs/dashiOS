/**
 * Keep Awake's page in Control Center (the design's control-center.png, "Its
 * page"): the tile grown into the header with its switch and what it does,
 * then the menu's choices in Control Center's dress (page-parts.tsx): for how
 * long, the lid row with its switch and, on battery, the guards' line; the
 * apps keeping it awake with Allow Sleep; Keep Awake Settings….
 */

import { Switch } from "@dashi/ui";
import { useEffect, useSyncExternalStore } from "react";
import { PageBody, PageFoot, PageHeader, PageNote, PageRow, PageSection } from "../control-center/page-parts.tsx";
import { formatTime, useClockPrefs } from "../shared/time/index.ts";
import { lengthChoices } from "./choices.ts";
import { useCountdownNow } from "./countdown.ts";
import type { KeepAwakeSource } from "./types.ts";
import { batteryLine, lidLine, stateLine } from "./words.ts";

export function KeepAwakePage({ source, onBack }: { source: KeepAwakeSource; onBack: () => void }) {
  const snapshot = useSyncExternalStore(source.subscribe, source.getSnapshot);
  const now = useCountdownNow(snapshot.until);
  const clock = useClockPrefs();
  const apps = source.apps();
  const { actions } = source;
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as the page opens: Helium's downloads, for their row.
  useEffect(() => source.refresh(), []);
  const choices = lengthChoices(snapshot, (at) => formatTime(new Date(at), clock));
  const lidOn = snapshot.settings.lid && !snapshot.lid.refused;
  return (
    <>
      <PageHeader
        testID="keep-awake-page-header"
        title="Keep Awake"
        detail={stateLine(
          snapshot,
          now,
          apps.map((app) => app.name),
        )}
        on={snapshot.on}
        onBack={onBack}
        toggle={{ on: snapshot.on, onChange: (on) => (on ? actions.turnOn(null) : actions.turnOff()) }}
      />
      <PageBody testID="keep-awake-page">
        <PageSection>{snapshot.on ? "For how long" : "Turn it on"}</PageSection>
        {choices.map((choice) => (
          <PageRow
            key={choice.key}
            testID={`keep-awake-page-length:${choice.key}`}
            label={choice.label}
            detail={choice.detail}
            checked={choice.checked}
            onPress={() => actions.turnOn(choice.until(Date.now()))}
          />
        ))}
        {snapshot.lid.present && (
          <>
            <PageRow
              testID="keep-awake-page-lid"
              label="Keep working with the lid closed"
              subtitle={lidLine(lidOn, snapshot.lid.refused)}
              control={
                <Switch
                  testID="keep-awake-page-lid-switch"
                  look="panel"
                  on={lidOn}
                  disabled={snapshot.lid.refused}
                  focusable={false}
                  label="Keep working with the lid closed"
                  onChange={actions.setLid}
                />
              }
              {...(snapshot.lid.refused ? {} : { onPress: () => actions.setLid(!lidOn) })}
            />
            {lidOn && snapshot.onBattery && <PageNote testID="keep-awake-page-battery">{batteryLine(snapshot.settings.limit)}</PageNote>}
          </>
        )}
        {apps.length > 0 && (
          <>
            <PageSection>Apps keeping it awake</PageSection>
            {apps.map((app) => (
              <PageRow
                key={app.name}
                testID={`keep-awake-page-app:${app.name}`}
                label={app.reason ? `${app.name} · ${app.reason}` : app.name}
                {...(app.icon ? { icon: app.icon } : {})}
              />
            ))}
            <PageRow testID="keep-awake-page-allow-sleep" label="Allow Sleep" onPress={actions.allowSleep} />
          </>
        )}
        <PageFoot testID="keep-awake-page-settings" label="Keep Awake Settings…" onPress={actions.settings} />
      </PageBody>
    </>
  );
}
