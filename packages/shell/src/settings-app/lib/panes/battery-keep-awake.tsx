/**
 * Keep Awake's group in Battery & power (the design's settings.png), under
 * "Turn the screen off after" and "Sleep after", which it overrides while on:
 * its switch, what turning it on chooses, on a laptop the lid option and how
 * long it may stay shut on battery, whether the bar shows it while off; then
 * the guards and its menu in one line. The values are the registry's
 * (settings.json `keepAwake`); the switch is Keep Awake itself. Keep Awake is
 * a thing with a colour of its own, the pane's green (SE-18): its row's knob
 * is the solid bean, white on green, as its menu's disc and its tile's knob
 * are while it is on; the switches and the chosen pills are the accent.
 */

import { Switch } from "@dashios/ui";
import { useSyncExternalStore } from "react";
import { bowlGlyph } from "../../../keepawake/glyphs.ts";
import type { KeepAwakeSource } from "../../../keepawake/index.ts";
import { Caption, Group } from "../../../shared/cards/index.ts";
import { paneColour } from "../../../shared/settings/index.ts";
import { Spot } from "../../spot.tsx";
import { Setting } from "../setting.tsx";

/** What the group says under it: the guards, and where the apps keeping it awake are listed. */
export const KEEP_AWAKE_NOTE =
  "It lets go by itself at 10 % battery, and the laptop sleeps if it gets hot with the lid closed. Its menu lists the apps keeping the computer awake.";

export function KeepAwakeGroup({ source }: { source: KeepAwakeSource }) {
  const snapshot = useSyncExternalStore(source.subscribe, source.getSnapshot);
  const { lid } = snapshot;
  // Its address ("Keep Awake Settings…", a search for it) scrolls to the whole group and lights it, not only its first row.
  return (
    <Spot id="battery/keep-awake" cards>
      <Group testID="keep-awake-group">
        <Setting id="battery/keep-awake" testID="keep-awake-row" spot={false} glyph={bowlGlyph(true)} colour={paneColour("battery")}>
          <Switch
            look="panel"
            testID="keep-awake-settings-switch"
            label="Keep Awake"
            on={snapshot.on}
            onChange={(on) => (on ? source.actions.turnOn(null) : source.actions.turnOff())}
          />
        </Setting>
        <Setting id="battery/keep-awake-length" control="keep-awake-length" stack={false} />
        {lid.present && <Setting id="battery/keep-awake-lid" control="keep-awake-lid" {...(lid.refused ? { detail: "This computer doesn't allow it" } : {})} />}
        {lid.present && <Setting id="battery/keep-awake-limit" control="keep-awake-limit" stack={false} />}
        <Setting id="battery/keep-awake-bar" control="keep-awake-bar" stack={false} />
      </Group>
      <Caption>{KEEP_AWAKE_NOTE}</Caption>
    </Spot>
  );
}

const NEVER = () => () => {};
const NONE = (): null => null;

/** Keep Awake holds the lid now (on, with the lid option): Dashi handles it, not the system's setting. */
export function useDashiHoldsLid(source: KeepAwakeSource | null): boolean {
  const snapshot = useSyncExternalStore(source?.subscribe ?? NEVER, source ? source.getSnapshot : NONE);
  return snapshot?.lid.held === true;
}

/** The lid row's line while Keep Awake holds the lid. */
export const DASHI_HOLDS_LID = "While Keep Awake keeps it working, Dashi handles the lid";
