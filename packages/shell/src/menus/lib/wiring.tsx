/** What the menus are wired to: Control Center's props, what choosing a row does, the popover's content, and the context the bar's menus are built from. */

import { isBuiltIn } from "@dashios/ui";
import type { ReactElement } from "react";
import pkg from "../../../package.json" with { type: "json" };
import { type AppMenuStore, ownerPids } from "../../app-menus/index.ts";
import { appFor } from "../../apps.ts";
import type { CompositorWindow, Output } from "../../compositor/index.ts";
import { keepFocusTime, LayoutStore } from "../../control-center/index.ts";
import { monitorLabel } from "../../display-config/monitors.ts";
import { launchEntry } from "../../entries.ts";
import { iconPath } from "../../shared/apps/index.ts";
import { controlFlags } from "../../shared/control-center/index.ts";
import { type AboutInfo, readAbout } from "../../shared/machine/index.ts";
import { chooseNetwork } from "../../wifi/index.ts";
import type { MenuController } from "../controller.ts";
import { helpCommand, openHelp } from "../launch.ts";
import { windowMenus } from "../model.ts";
import type { ControlCenterStores, EntryFor, MenusOptions } from "../options.ts";
import type { MenuAction, MenuContext, PowerKind, WindowMenu } from "../types.ts";
import type { AboutTarget, ActionDeps } from "./actions.ts";
import type { EnergyApp } from "./activity-monitor.ts";
import { computerLines, productName } from "./computer.ts";
import type { ComputerInfo } from "./computer-sheet.tsx";
import type { Dialogs } from "./dialogs.tsx";
import { PopoverRoot } from "./popover.tsx";
import type { AboutInfo as AppAbout } from "./power-sheets.tsx";
import type { MenuStores } from "./stores.ts";

export const SETTLE_MS = 150;

export interface ActionWiring {
  options: MenusOptions;
  appMenus: AppMenuStore;
  entryFor: EntryFor;
  dialogs: Dialogs;
  /** The sheet names the app the menu was opened over, which no longer has the keyboard. */
  lastAppName(): string;
}

export function actionDeps({ options, appMenus, entryFor, dialogs, lastAppName }: ActionWiring): ActionDeps {
  const { compositor } = options;
  const confirmPower = (what: PowerKind): void => dialogs.confirm(what);
  return {
    compositor,
    arranger: options.arranger,
    lock: () => void setTimeout(options.lock, SETTLE_MS),
    launchApp: (appId) => {
      const entry = entryFor(appId);
      return entry ? launchEntry(entry) !== null : false;
    },
    showAbout: (target) =>
      target.kind === "dashi"
        ? dialogs.computer(computerInfo(options), () => options.openSettingsPane?.("about"))
        : dialogs.about(aboutInfo(target, entryFor(target.appId)?.icon)),
    confirmPower,
    suspend: () => void setTimeout(options.sleep, SETTLE_MS),
    openHelp,
    showShortcuts: () => options.showShortcuts(lastAppName()),
    openForceQuit: () => options.openForceQuit(),
    openSettings: () => options.openSettings?.(),
    openSearch: () => options.openSearch?.(),
    selectAppItem: (pid, id) => void appMenus.select(pid, id),
    appQuitting: (pid) => void appMenus.quitting(ownerPids(pid)),
    moveToSpace: (window, space, screen) => options.desktops?.move(window, space, screen) ?? Promise.resolve(),
  };
}

/** About This Computer: "DashiOS 0.10.0", the machine as Settings › About reads it, and the wallpaper in use. */
export function computerInfo(options: Pick<MenusOptions, "wallpaperPicture">, about: AboutInfo | null = null): ComputerInfo {
  const machine = about ?? readAbout();
  return { title: productName(pkg.version), lines: computerLines(machine), picture: (dark) => options.wallpaperPicture?.(dark) ?? null };
}

export function aboutInfo(target: Extract<AboutTarget, { kind: "app" }>, icon: string | undefined): AppAbout {
  return {
    title: target.name,
    icon: icon ?? iconPath("generic"),
    lines: [target.appId || "No app id", ...(target.pid === null ? [] : [`Process ${target.pid}`])],
  };
}

export function controlCenterProps(options: MenusOptions, stores: MenuStores, closeMenus: () => void, chargeLimit: () => number | null): ControlCenterStores {
  const { wifi, devices, sound, bluetooth, passwords } = stores;
  // Focus turned on for a while turns off when its time comes (CC-6): the shell's one store keeps the time.
  keepFocusTime(controlFlags());
  return {
    flags: controlFlags(),
    devices,
    system: options.system,
    wifi,
    sound,
    ...(options.mixer ? { mixer: options.mixer } : {}),
    bluetooth,
    ...(options.laptop ? { laptop: options.laptop } : {}),
    layout: options.layout ?? new LayoutStore(null),
    ...(options.appletControls ? { applets: options.appletControls } : {}),
    chargeLimit,
    ...(options.mirror ? { mirror: options.mirror } : {}),
    ...(options.keepAwake ? { keepAwake: options.keepAwake } : {}),
    ...(options.screens ? { screens: options.screens } : {}),
    onSettings: (pane) => {
      closeMenus();
      options.openSettingsPane?.(pane);
    },
    onJoin: (network) =>
      void chooseNetwork(wifi, network, (secured) => {
        // The sheet takes the keyboard; the popover would only sit in its way.
        closeMenus();
        passwords.ask(secured);
      }),
    onLock: () => {
      closeMenus();
      setTimeout(options.lock, SETTLE_MS);
    },
  };
}

export interface PopoverWiring {
  options: MenusOptions;
  controller: MenuController;
  appMenus: AppMenuStore;
  controlCenter: ControlCenterStores;
  chargeLimit: () => number | null;
  /** A row of a bar menu was chosen over the app called `appName`. */
  onChoose(action: MenuAction, appName: string): void;
  /** Opens Activity Monitor's Energy tab, with the app chosen. */
  showEnergy(app?: EnergyApp): Promise<boolean>;
}

export function popoverElement({ options, controller, appMenus, controlCenter, chargeLimit, onChoose, showEnergy }: PopoverWiring): ReactElement {
  return (
    <PopoverRoot
      controller={controller}
      appMenus={appMenus}
      controlCenter={controlCenter}
      notifications={options.notifications}
      dockInset={(output) => options.dockInset?.(output) ?? 0}
      onChoose={onChoose}
      onDockChoose={options.runDock}
      onStatusChoose={(action) => (action.kind === "activity-monitor" ? void showEnergy(action.app) : options.runStatus(action))}
      onStatusClosed={(key) => options.statusClosed?.(key)}
      {...(options.agentsPanel ? { agentsPanel: options.agentsPanel } : {})}
      {...(options.keepAwakeMenu ? { keepAwakeMenu: options.keepAwakeMenu } : {})}
      {...(options.overflowRow ? { overflowRow: options.overflowRow } : {})}
      {...(options.desktopMenu ? { desktopMenu: options.desktopMenu } : {})}
      {...(options.accessible ? { accessible: options.accessible } : {})}
      {...(options.battery
        ? {
            battery: {
              ...options.battery,
              chargeLimit,
              onApp: (app) => void showEnergy(app),
              onAction: (action) => (action.kind === "activity-monitor" ? void showEnergy(action.app) : options.runStatus(action)),
              onSettings: () => options.runStatus({ kind: "battery-settings" }),
            },
          }
        : {})}
    />
  );
}

export interface MenuContexts {
  /** The context for the menu opened over `appName`. */
  context(appName: string): Promise<MenuContext>;
  menusOf(window: CompositorWindow): Promise<WindowMenu[]>;
}

/** The screens with a desktop of their own (on, not mirroring, placed), each named as Displays names it. */
export function menuScreens(outputs: readonly Output[]): NonNullable<MenuContext["screens"]> {
  return outputs.flatMap((output) =>
    output.enabled && output.mirrorOf === null && output.frame
      ? [{ name: output.name, label: monitorLabel({ ...output, builtIn: isBuiltIn(output.name) }), frame: output.frame }]
      : [],
  );
}

export function menuContexts(options: MenusOptions, appMenus: AppMenuStore, entryFor: EntryFor): MenuContexts {
  const { compositor } = options;
  const desktopsNow = (): Pick<MenuContext, "desktops"> => {
    const desktops = options.desktops?.getSnapshot();
    return desktops
      ? {
          desktops: {
            labels: desktops.labels,
            current: desktops.current,
            ...(desktops.fullscreen ? { fullscreen: desktops.fullscreen } : {}),
            ...(desktops.rows ? { rows: desktops.rows } : {}),
          },
        }
      : {};
  };

  /** The screens for the Window menu's "Move to" rows, named as Displays names them. */
  const screensNow = async (): Promise<Pick<MenuContext, "screens">> => {
    const outputs = await (compositor?.outputs() ?? Promise.resolve([])).catch(() => []);
    return { screens: menuScreens(outputs) };
  };

  const context = async (appName: string): Promise<MenuContext> => {
    const [windows, screens] = await Promise.all([(compositor?.windows() ?? Promise.resolve([])).catch(() => []), screensNow()]);
    const focused = windows.find((window) => window.focused) ?? null;
    return {
      appName,
      windows,
      focused,
      canLaunch: focused !== null && entryFor(focused.appId) !== undefined,
      canOpenHelp: helpCommand() !== null,
      arrangement: focused ? (options.arranger?.arrangement(focused.id) ?? null) : null,
      ...desktopsNow(),
      ...screens,
    };
  };

  const menusOf = async (window: CompositorWindow): Promise<WindowMenu[]> => {
    const [windows, screens] = await Promise.all([(compositor?.windows() ?? Promise.resolve([])).catch(() => []), screensNow()]);
    const appName = appFor(options.apps, window, entryFor).name;
    const app = appMenus.menusFor(ownerPids(window.pid));
    const ctx: MenuContext = {
      appName,
      windows,
      focused: window,
      canLaunch: entryFor(window.appId) !== undefined,
      canOpenHelp: helpCommand() !== null,
      app,
      arrangement: options.arranger?.arrangement(window.id) ?? null,
      ...desktopsNow(),
      ...screens,
    };
    return windowMenus(ctx);
  };
  return { context, menusOf };
}
