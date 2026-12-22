/**
 * Settings › Notifications' apps (the Notifications board, D1577): each app that has sent a notification, with its
 * icon and a one-line summary ("Banner · sound · count on the Dock"), opening to its four choices on a card of their
 * own inside the list (the board's inset box): Allow notifications, How they show (Banner, Stays, List only), Play a
 * sound, Count on its Dock icon. And Focus's "Let through": the apps whose banners show in Focus.
 */

import { CHEVRON_DOWN, CHEVRON_RIGHT, SPACE, TextLink, useControlColors } from "@dashios/ui";
import { Svg, View } from "@mirinjs/metal";
import { useState } from "react";
import {
  type AppChoice,
  type AppPolicy,
  appPolicy,
  appSummary,
  type NotificationSettings,
  type ShowAs,
  withAppChoice,
} from "../../../notifications/settings.ts";
import { Group, Note } from "../../../shared/cards/index.ts";
import type { SettingsStore } from "../../store.ts";
import { Choices, Switch } from "../../ui.tsx";
import { Setting } from "../setting.tsx";
import { AppDisc } from "./app-disc.tsx";
import { ListRow } from "./parts.tsx";

export interface ListedApp {
  key: string;
  name: string;
  icon?: string;
}

const SHOW_OPTIONS: ReadonlyArray<{ value: ShowAs; label: string }> = [
  { value: "banner", label: "Banner" },
  { value: "stays", label: "Stays" },
  { value: "list", label: "List only" },
];

/** The chevron at an app's row: down while it is open. */
const DISCLOSE = { glyph: 12 } as const;

function Disclose({ open }: { open: boolean }) {
  const { muted } = useControlColors();
  return <Svg markup={open ? CHEVRON_DOWN : CHEVRON_RIGHT} size={DISCLOSE.glyph} color={muted} />;
}

const NO_APP = "No app has sent a notification yet.";

/** Every app, each opening to its choices. */
export function AppRows({ settings, choices, apps }: { settings: SettingsStore; choices: NotificationSettings; apps: readonly ListedApp[] }) {
  const [open, setOpen] = useState<string | null>(null);
  if (apps.length === 0) return <Note>{NO_APP}</Note>;
  const change = (key: string, choice: AppChoice) => settings.patch("notifications", { apps: withAppChoice(choices.apps, key, choice) });
  return apps.map((app) => {
    const policy = appPolicy(choices, app.key);
    const opened = open === app.key;
    return (
      <View key={app.key}>
        <ListRow
          testID={`notifications-app:${app.key}`}
          name={app.name}
          detail={appSummary(policy)}
          leading={<AppDisc icon={app.icon} name={app.name} />}
          onPress={() => setOpen(opened ? null : app.key)}
        >
          <Disclose open={opened} />
        </ListRow>
        {opened ? (
          <View testID={`notifications-app-choices:${app.key}`} style={{ paddingHorizontal: SPACE.m, paddingBottom: SPACE.m }}>
            <AppChoices app={app} policy={policy} onChange={(choice) => change(app.key, choice)} />
          </View>
        ) : null}
      </View>
    );
  });
}

/** One app's four choices. */
function AppChoices({ app, policy, onChange }: { app: ListedApp; policy: AppPolicy; onChange: (choice: AppChoice) => void }) {
  return (
    <Group testID={`notifications-app-card:${app.key}`}>
      <Setting id="notifications/app-allow" spot={false}>
        <Switch testID={`app-allow:${app.key}`} label="Allow notifications" on={policy.allow} onChange={(on) => onChange({ allow: on })} />
      </Setting>
      <Setting id="notifications/app-show" spot={false}>
        <Choices testID={`app-show:${app.key}`} value={policy.show} options={SHOW_OPTIONS} onChange={(show) => onChange({ show })} />
      </Setting>
      <Setting id="notifications/app-sound" spot={false}>
        <Switch testID={`app-sound:${app.key}`} label="Play a sound" on={policy.sound} onChange={(on) => onChange({ sound: on })} />
      </Setting>
      <Setting id="notifications/app-count" spot={false}>
        <Switch testID={`app-count:${app.key}`} label="Count on its Dock icon" on={policy.count} onChange={(on) => onChange({ count: on })} />
      </Setting>
    </Group>
  );
}

/** "Calendar, and anything urgent". */
export function letThroughWords(choices: NotificationSettings, apps: readonly ListedApp[]): string {
  const names = (choices.letThrough ?? []).map((key) => apps.find((app) => app.key === key)?.name ?? key);
  return names.length === 0 ? "Anything urgent" : `${names.join(", ")}, and anything urgent`;
}

/** Focus's Let through row: what it lets through, and Choose…, which opens the apps under Focus's card. */
export function LetThroughRow({
  choices,
  apps,
  choosing,
  onChoose,
}: {
  choices: NotificationSettings;
  apps: readonly ListedApp[];
  choosing: boolean;
  onChoose: () => void;
}) {
  return (
    <Setting id="notifications/let-through" detail={letThroughWords(choices, apps)}>
      <TextLink look="panel" testID="let-through-choose" label={choosing ? "Done" : "Choose…"} onPress={onChoose} />
    </Setting>
  );
}

/** The apps to let through Focus, each with its switch: a card of their own. */
export function LetThroughApps({ settings, choices, apps }: { settings: SettingsStore; choices: NotificationSettings; apps: readonly ListedApp[] }) {
  const through = choices.letThrough ?? [];
  const set = (key: string, on: boolean) =>
    settings.patch("notifications", { letThrough: on ? [...through.filter((each) => each !== key), key] : through.filter((each) => each !== key) });
  return (
    <Group testID="notifications-let-through" list="list">
      {apps.length === 0 ? (
        <Note>{NO_APP}</Note>
      ) : (
        apps.map((app) => (
          <ListRow key={app.key} testID={`let-through:${app.key}`} name={app.name} leading={<AppDisc icon={app.icon} name={app.name} />}>
            <Switch
              testID={`let-through-switch:${app.key}`}
              label={`Let ${app.name} through`}
              on={through.includes(app.key)}
              onChange={(on) => set(app.key, on)}
            />
          </ListRow>
        ))
      )}
    </Group>
  );
}
