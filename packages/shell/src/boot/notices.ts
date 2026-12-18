/**
 * What speaks to the person through notifications (main.tsx): the banners
 * themselves, "Show in folder", low-battery warnings, Calendar's alerts, the
 * daily look for updates; and Control Center's switches that follow them
 * (Focus and its schedule, Night Shift, Dark Mode).
 */

import { activeScreen } from "../active-screen.ts";
import { startAppearance } from "../appearance/index.ts";
import { launch, ownApp } from "../apps.ts";
import { type CalendarService, startCalendar } from "../calendar/index.ts";
import type { Compositor } from "../compositor/index.ts";
import { followSoftwareBrightness } from "../display-config/software-brightness.ts";
import type { DockPrefs } from "../dock/index.ts";
import { type FileManagerService, filesLaunch, serveFileManager } from "../file-manager.ts";
import { startNightShift } from "../night-shift.ts";
import { BANNER_NAMESPACE, bannerNeeds, keepFocusSchedule, type NotificationStore, type Notifications, startNotifications } from "../notifications/index.ts";
import type { SettingsStore } from "../settings-app/index.ts";
import type { RegistryStores } from "../settings-app/registry/index.ts";
import { controlFlags, type FlagsStore } from "../shared/control-center/index.ts";
import { Software, standIn } from "../shared/software/index.ts";
import { checkPath, openSoftwareUpdates, UpdateCheck, UpdatesWaiting, whenStoreCloses } from "../software/index.ts";
import { BatteryAlerts, type System } from "../system/index.ts";
import type { ToplevelStore } from "../toplevels.ts";
import type { Look } from "./look.ts";
import type { LateParts } from "./parts.ts";
import type { Late, Services } from "./services.ts";
import type { Guards } from "./system.ts";

export interface Notices {
  fileManager: Promise<FileManagerService | null>;
  notifications: Notifications;
}

/** "Show in folder", and the notifications themselves. */
export function startNotices(compositor: Compositor | null, services: Services, late: Late<LateParts>): Notices {
  // Notifications: org.freedesktop.Notifications on the session bus, with banners
  // at the top right. If the bus is missing or the name is taken, it logs and
  // the shell goes on without.
  // "Show in folder" from browsers and other apps (org.freedesktop.FileManager1): Dashi's Files answers.
  const fileManager = serveFileManager((args, startup) => {
    const files = filesLaunch(ownApp("dev.dashi.files"), args, startup);
    if (files) launch(files);
  });
  services.add("file manager", () => void fileManager.then((service) => service?.close()));
  const notifications = startNotifications(undefined, {
    screen: () => (compositor ? activeScreen(compositor) : Promise.resolve(undefined)),
    // A banner's More: its menu on the menus' popover, once the menus are up.
    openMore: ({ id, right, y, output }) => void late.peek("menus")?.controller.openPopover({ kind: "banner-more", id, right, y }, output),
  });
  services.add("notifications", () => notifications.close());
  return { fileManager, notifications };
}

type SystemState = ReturnType<System["store"]["getSnapshot"]>;

/** Whether the daily look for updates may run now: online, and on a charger or with no battery. */
export function mayLookForUpdates({ battery, network }: Pick<SystemState, "battery" | "network">): boolean {
  return network?.kind !== "offline" && battery?.state !== "discharging";
}

interface SpokenNeeds {
  notifications: Notifications;
  toplevels: ToplevelStore;
  system: System;
  developmentRun: boolean;
  services: Services;
  late: Late<LateParts>;
}

/** Low-battery warnings, Calendar's alerts and the daily look for updates, all told in notifications. */
export function startSpoken({ notifications, toplevels, system, developmentRun, services, late }: SpokenNeeds): CalendarService {
  // Low-battery warnings go through that store (system/battery-alerts.ts).
  services.add("battery alerts", new BatteryAlerts(notifications.store).start());
  // Calendar's alerts fire from here, window open or not; the notification center's month marks the days with
  // events and opens the app on one (calendar/). A development run keeps what has fired in memory, not in the state folder.
  const calendar = startCalendar({ notifications: notifications.store, toplevels, ...(developmentRun ? { statePath: null } : {}) });
  services.add("calendar", () => calendar.close());
  // The daily look for app and system updates, told in one quiet notification; it installs nothing (software/update-check.ts).
  // How many wait is Packages' count in the Dock (DK-3); Packages' last window closing looks again, quietly.
  const waiting = late.set("updatesWaiting", new UpdatesWaiting());
  const check = new UpdateCheck({
    software: new Software(standIn() ?? {}),
    notifications: notifications.store,
    open: () =>
      openSoftwareUpdates({
        windows: () => toplevels.getSnapshot(),
        activate: (id) => toplevels.act(id, "activate"),
        openWith: (appId, env) => late.get("openWith")(appId, env),
      }),
    canLook: () => mayLookForUpdates(system.store.getSnapshot()),
    statePath: developmentRun ? null : checkPath(),
    waiting,
  });
  services.add("update check", check.start());
  services.add(
    "store closes",
    whenStoreCloses(toplevels, () => void check.recount()),
  );
  return calendar;
}

export interface Switches {
  /** Focus, Dark Mode, Night Shift: Control Center's switches. */
  flags: FlagsStore;
  /** The notifications, for Settings › Notifications: the apps that have sent some. */
  notifications: NotificationStore;
  /** The settings registry's rows read and change through these (settings-app/registry/): the launcher's, links', and agents'. */
  registryStores: RegistryStores;
}

/** Control Center's switches, and what follows them: the banners, Night Shift, Dark Mode for apps and the window chrome. */
export function startSwitches(
  compositor: Compositor | null,
  { settingsStore, dockPrefs, notifications, look, guards }: SwitchNeeds,
  services: Services,
): Switches {
  // Focus is Control Center's switch; the store holds banners while it's on, and follows the person's choices.
  const flags = controlFlags();
  const registryStores: RegistryStores = { settings: settingsStore, flags, dock: dockPrefs };
  const { store } = notifications;
  const followFlags = () => store.setDoNotDisturb(flags.getSnapshot().dnd);
  followFlags();
  services.add("flags", flags.subscribe(followFlags));
  const choices = () => settingsStore.getSnapshot().data.notifications;
  const followChoices = () => store.setSettings(choices());
  followChoices();
  services.add("notification choices", settingsStore.subscribe(followChoices));
  // Focus on a schedule (D1571), and previews hidden while locked (D1572).
  services.add("focus schedule", keepFocusSchedule(flags, choices));
  store.setLocked(guards.screenLocked());
  services.add(
    "notifications locked",
    guards.onLocked((locked) => store.setLocked(locked)),
  );
  // Night Shift warms the screens when its switch is on (night-shift.ts).
  services.add("night shift", compositor ? startNightShift(compositor, flags) : () => {});
  if (compositor) {
    services.add(
      "software brightness",
      followSoftwareBrightness(compositor, () => settingsStore.getSnapshot().data.displays, settingsStore.subscribe),
    );
  }
  // Dark Mode repaints the shell by itself (theme.ts); apps are told here (appearance/).
  services.add("appearance", startAppearance(flags, { ...look.appearanceDeps, corners: look.gtkCorners }));
  // The compositor's title bars and the windows' depth follow Dark Mode too (the ring, the accent) (IPC `chrome`, `window-style`).
  const tellChrome = () => {
    const { dark, accent } = flags.getSnapshot();
    look.chromeStyle?.setDark(dark);
    look.glass?.set({ dark });
    look.windowStyle?.set({ dark, accent: accent ?? null });
  };
  tellChrome();
  services.add("chrome", flags.subscribe(tellChrome));
  // The banners name their glyphs' colours to the glass floor as they come and go (GL-5, D1003).
  const nameBanners = () => look.glass?.name(BANNER_NAMESPACE, bannerNeeds(notifications.store.getSnapshot().banners));
  services.add("the banners' floor", notifications.store.subscribe(nameBanners));
  return { flags, notifications: store, registryStores };
}

interface SwitchNeeds {
  settingsStore: SettingsStore;
  dockPrefs: DockPrefs;
  notifications: Notifications;
  look: Look;
  guards: Pick<Guards, "screenLocked" | "onLocked">;
}
