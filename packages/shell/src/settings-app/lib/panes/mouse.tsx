/** Mouse: natural scrolling, tracking and scrolling speed, acceleration, pointer smoothing and contrast. Written to settings.json `input.mouse`. */

import { Caption, Group } from "../../../shared/cards/index.ts";
import { useSettings } from "../../hooks.ts";
import type { SettingsStore } from "../../store.ts";
import { Page } from "../../ui.tsx";
import { DEFAULTS } from "../controls.ts";
import { Setting } from "../setting.tsx";
import { ScrollSpeedRow, SpeedRow } from "./speed-row.tsx";

export function MousePane({ settings }: { settings: SettingsStore }) {
  const { mouse } = useSettings(settings).data;
  return (
    <Page title="Mouse">
      <Group>
        <Setting id="mouse/natural-scrolling" control="mouse-natural" />
        <SpeedRow
          id="mouse/tracking-speed"
          testID="mouse-speed"
          value={mouse.accelSpeed ?? DEFAULTS.accelSpeed}
          onCommit={(accelSpeed) => settings.patch("mouse", { accelSpeed })}
        />
        <ScrollSpeedRow
          id="mouse/scrolling-speed"
          testID="mouse-scroll-speed"
          value={mouse.scrollSpeed}
          onCommit={(scrollSpeed) => settings.patch("mouse", { scrollSpeed })}
        />
        <Setting id="mouse/acceleration" stack={false} control="mouse-profile" />
        <Setting id="mouse/smooth-pointer" control="mouse-smoothing" />
        <Setting id="mouse/reduce-pointer-trails" control="mouse-reduce-trails" />
      </Group>
      <Caption>With no mouse connected, these apply when one is plugged in.</Caption>
    </Page>
  );
}
