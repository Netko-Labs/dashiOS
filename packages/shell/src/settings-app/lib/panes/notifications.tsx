/**
 * Notifications (the Notifications board; decisions.md D1570 to D1579): Focus, the same switch as Control
 * Center's, with its schedule and the apps it lets through; whether a notification's words show; and every app
 * that has sent one, each opening to its own choices (notifications-apps.tsx). The choices are settings.json's
 * `notifications` (notifications/settings.ts), which the shell follows at once.
 */

import { useState, useSyncExternalStore } from "react";
import { DEFAULT_FOCUS_SCHEDULE, type NotificationSettings } from "../../../notifications/settings.ts";
import type { SeenApp } from "../../../notifications/types.ts";
import { Caption, Group } from "../../../shared/cards/index.ts";
import type { PaneContext } from "../../context.ts";
import { useSettings } from "../../hooks.ts";
import type { SettingsStore } from "../../store.ts";
import { Choices, Page } from "../../ui.tsx";
import { clockLabel, clockText, FROM_HOURS, minutesOf, TO_HOURS, timeChoices } from "../night.ts";
import { Setting } from "../setting.tsx";
import { AppRows, LetThroughApps, LetThroughRow, type ListedApp } from "./notifications-apps.tsx";

const NO_APPS: readonly SeenApp[] = [];
const nobody = (): (() => void) => () => {};

/** The apps Settings lists: those that sent notifications, then any the file has choices for, by name. */
export function listedApps(seen: readonly SeenApp[], settings: NotificationSettings, installed?: PaneContext["installedApp"]): ListedApp[] {
  const keys = [...new Set([...seen.map((app) => app.key), ...Object.keys(settings.apps ?? {}), ...(settings.letThrough ?? [])])];
  return keys
    .map((key) => {
      const found = installed?.(key);
      const sent = seen.find((app) => app.key === key);
      const icon = found?.icon ?? (sent?.icon.startsWith("/") ? sent.icon : undefined);
      return { key, name: found?.name ?? sent?.name ?? key, ...(icon ? { icon } : {}) };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** "Every day, 10 PM to 7 AM". */
export function scheduleWords(settings: NotificationSettings): string {
  const from = minutesOf(settings.from ?? DEFAULT_FOCUS_SCHEDULE.from) ?? 0;
  const to = minutesOf(settings.to ?? DEFAULT_FOCUS_SCHEDULE.to) ?? 0;
  return `Every day, ${clockLabel(from)} to ${clockLabel(to)}`;
}

export interface NotificationsPaneProps {
  settings: SettingsStore;
  /** The apps that have sent notifications; none listed without it. */
  notifications?: PaneContext["notifications"] | undefined;
  installedApp?: PaneContext["installedApp"] | undefined;
}

export function NotificationsPane({ settings, notifications: store, installedApp }: NotificationsPaneProps) {
  const { notifications } = useSettings(settings).data;
  const seen = useSyncExternalStore(store?.subscribe ?? nobody, () => store?.getSnapshot().apps ?? NO_APPS);
  const apps = listedApps(seen, notifications, installedApp);
  const [choosing, setChoosing] = useState(false);
  return (
    <Page title="Notifications">
      <Caption above>Focus</Caption>
      <Group testID="notifications-focus">
        <Setting id="notifications/do-not-disturb" control="notifications-dnd" />
        <Setting id="notifications/focus-schedule" control="notifications-schedule" detail={notifications.scheduled ? scheduleWords(notifications) : null} />
        {notifications.scheduled ? <ScheduleTimes settings={settings} choices={notifications} /> : null}
        <LetThroughRow choices={notifications} apps={apps} choosing={choosing} onChoose={() => setChoosing(!choosing)} />
      </Group>
      {choosing ? <LetThroughApps settings={settings} choices={notifications} apps={apps} /> : null}
      <Caption>Focus is the same switch as in Control Center. Banners it holds back still land in the list.</Caption>
      <Group testID="notifications-preview">
        <Setting id="notifications/preview" control="notifications-preview-choice" />
      </Group>
      <Caption>Unlocked hides what notifications say while the screen is locked.</Caption>
      <Caption above>Apps</Caption>
      <Group testID="notifications-apps" list="list">
        <AppRows settings={settings} choices={notifications} apps={apps} />
      </Group>
    </Page>
  );
}

/** When the schedule starts and ends. */
function ScheduleTimes({ settings, choices }: { settings: SettingsStore; choices: NotificationSettings }) {
  const from = minutesOf(choices.from ?? DEFAULT_FOCUS_SCHEDULE.from);
  const to = minutesOf(choices.to ?? DEFAULT_FOCUS_SCHEDULE.to);
  return (
    <>
      <Setting id="notifications/focus-from">
        <Choices
          testID="focus-from"
          value={clockText(from ?? 0)}
          options={timeChoices(FROM_HOURS, from)}
          onChange={(value) => settings.patch("notifications", { from: value })}
        />
      </Setting>
      <Setting id="notifications/focus-to">
        <Choices
          testID="focus-to"
          value={clockText(to ?? 0)}
          options={timeChoices(TO_HOURS, to)}
          onChange={(value) => settings.patch("notifications", { to: value })}
        />
      </Setting>
    </>
  );
}
