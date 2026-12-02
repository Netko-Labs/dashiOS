/**
 * Lock screen (lock2/widgets' `settings.png`, placement b; decisions.md D993): the lock as it will look on the
 * person's wallpaper, its widgets (the weather beside the clock, up to two cards above you), each with a − and
 * the ones that can be added, whether their details show while locked, whether one live thing may show, and that
 * no notifications do. Then locking now, and when the screens go dark by themselves, which is set in one place,
 * Battery & power, beside sleep (this row says what it is, and links there by the pane's name: SE-14). Editing on
 * the lock itself comes later.
 */

import { GlyphButton, REMOVE, SPACE, TextLink, TYPE, useControlColors } from "@dashi/ui";
import { Text, View } from "@mirinjs/metal";
import { DEFAULT_LOCK_WIDGETS, LOCK_WIDGET_NAMES, LOCK_WIDGETS, type LockWidget, lockWidgets, MOST_CARDS, withWidget } from "../../../lock/settings.ts";
import { Button, Caption, Group } from "../../../shared/cards/index.ts";
import { paneTitle } from "../../../shared/settings/index.ts";
import { formatLongDay, formatTimeBare, useClockPrefs } from "../../../shared/time/index.ts";
import { DEFAULT_WALLPAPER_MODE, wallpaperStill } from "../../../wallpaper/index.ts";
import { useSettings } from "../../hooks.ts";
import type { SettingsStore } from "../../store.ts";
import { Page } from "../../ui.tsx";
import { BLANK_CHOICES, blankChoice, DEFAULT_BLANK_AFTER } from "../controls.ts";
import { Setting } from "../setting.tsx";
import { LockPreview } from "./lock-preview.tsx";

/** "After 5 minutes", or "Never". */
export function blankWords(seconds: number): string {
  const choice = BLANK_CHOICES.find((each) => each.value === blankChoice(seconds));
  return seconds === 0 || !choice ? "Never" : `After ${choice.label}`;
}

/** Where a widget goes on the lock, in words. */
const placeOf = (widget: LockWidget): string => (widget === "weather" ? "Beside the clock" : "A card above you");

export function LockScreenPane({ settings, lock, show }: { settings: SettingsStore; lock: () => void; show: (pane: "battery", row: string) => void }) {
  const { idle, lockScreen, wallpaper } = useSettings(settings).data;
  const seconds = idle.blankAfterSeconds ?? DEFAULT_BLANK_AFTER;
  const placed = lockScreen.widgets ?? DEFAULT_LOCK_WIDGETS;
  const set = (widget: LockWidget, on: boolean): void => settings.patch("lockScreen", { widgets: withWidget(placed, widget, on) });
  const prefs = useClockPrefs();
  const now = new Date();
  return (
    <Page title={paneTitle("lock-screen")}>
      <Group>
        <View style={{ padding: SPACE.inset, alignItems: "center" }}>
          <LockPreview
            still={wallpaperStill({ ...wallpaper, mode: wallpaper.mode ?? DEFAULT_WALLPAPER_MODE })}
            widgets={lockWidgets(lockScreen)}
            day={formatLongDay(now, prefs)}
            time={formatTimeBare(now, prefs)}
          />
        </View>
      </Group>
      <Group>
        <Setting id="lock-screen/widgets" />
        {placed.map((widget) => (
          <WidgetRow key={widget} widget={widget} onRemove={() => set(widget, false)} />
        ))}
        <AddRow placed={placed} onAdd={(widget) => set(widget, true)} />
      </Group>
      <Group>
        <Setting id="lock-screen/show-details" control="lock-show-details" />
        <Setting id="lock-screen/live" control="lock-live" />
        <Setting id="lock-screen/notifications">
          <NoneWord />
        </Setting>
      </Group>
      <Group>
        <Setting id="lock-screen/lock-now">
          <Button testID="lock-now" label="Lock" primary onPress={lock} />
        </Setting>
        <Setting id="lock-screen/turn-display-off" detail={`${blankWords(seconds)}. Set in ${paneTitle("battery")}, beside sleep.`}>
          <TextLink look="panel" testID="lock-blank" label={paneTitle("battery")} onPress={() => show("battery", "turn-display-off")} />
        </Setting>
      </Group>
      <Caption keys="⌃❖Q">Locking is also in the Dashi menu, and on</Caption>
    </Page>
  );
}

/** "None": what the lock shows of notifications (LK-8). */
function NoneWord() {
  const colors = useControlColors();
  return <Text style={{ fontSize: TYPE.panel.body.size, color: colors.muted }}>None</Text>;
}

/** One widget on the lock: its name, where it goes, and a − that takes it away. */
function WidgetRow({ widget, onRemove }: { widget: LockWidget; onRemove: () => void }) {
  const colors = useControlColors();
  return (
    <View
      testID={`lock-widget-${widget}`}
      style={{ flexDirection: "row", alignItems: "center", gap: SPACE.m, paddingHorizontal: SPACE.page, paddingVertical: SPACE.s }}
    >
      <View style={{ flex: 1, flexDirection: "column" }}>
        <Text style={{ fontSize: TYPE.panel.name.size, color: colors.offInk }}>{LOCK_WIDGET_NAMES[widget]}</Text>
        <Text style={{ fontSize: TYPE.panel.detail.size, color: colors.muted }}>{placeOf(widget)}</Text>
      </View>
      <GlyphButton glyph={REMOVE} label={`Remove ${LOCK_WIDGET_NAMES[widget]}`} onPress={onRemove} testID={`lock-remove-${widget}`} filled />
    </View>
  );
}

/** The widgets that can be added: a card only while there are fewer than two. */
function AddRow({ placed, onAdd }: { placed: readonly LockWidget[]; onAdd: (widget: LockWidget) => void }) {
  const cards = placed.filter((each) => each !== "weather").length;
  const open = LOCK_WIDGETS.filter((each) => !placed.includes(each) && (each === "weather" || cards < MOST_CARDS));
  if (open.length === 0) return null;
  return (
    <View
      testID="lock-add"
      style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACE.m, paddingHorizontal: SPACE.page, paddingVertical: SPACE.s }}
    >
      {open.map((widget) => (
        <Button key={widget} testID={`lock-add-${widget}`} label={`+ ${LOCK_WIDGET_NAMES[widget]}`} onPress={() => onAdd(widget)} />
      ))}
    </View>
  );
}
