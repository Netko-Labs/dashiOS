/**
 * What the popover surface draws: a transparent sheet over everything below
 * the menu bar, so a click anywhere outside the panel closes it, with the
 * open dropdown, Control Center, or the notification center on it.
 */

import { type NativeHostOptions, Text, View } from "@mirinjs/metal";
import type { ReactElement } from "react";
import { useEffect, useState } from "react";
import { type AppMenuStore, useAppMenus } from "../../app-menus/index.ts";
import { BatteryPopover, type BatteryPopoverSources } from "../../battery/index.ts";
import { ControlCenterPanel, type ControlCenterProps } from "../../control-center/index.ts";
import type { DockMenuAction } from "../../dock/types.ts";
import { BannerMore, NotificationArea, type NotificationStore } from "../../notifications/index.ts";
import { barHeightNow, DOCK, DOCK_HEIGHT, MENU_BAR_HEIGHT } from "../../theme.ts";
import { openerOf, widgetHub } from "../../widgets/index.ts";
import { type MenuController, useMenus } from "../controller.ts";
import { POPOVER_NAMESPACE } from "../floor.ts";
import { buildMenu } from "../model.ts";
import type { StatusMenuAction } from "../status-menu.ts";
import type { MenuAction, MenuEntry } from "../types.ts";
import { BarDropdown } from "./view.tsx";

/** The live region's words: read by screen readers, never seen. */
const SPOKEN = { size: 1 } as const;

/** A status item's menu: the dropdown, telling its owner when it goes, however it went. */
function StatusDropdown({
  entries,
  right,
  room,
  fromKeys,
  onSide,
  onClosed,
  onClose,
  onChoose,
}: {
  entries: readonly MenuEntry<StatusMenuAction>[];
  right: number;
  room: { width: number; height: number };
  fromKeys: boolean;
  onSide: (toward: "left" | "right") => void;
  onClosed: () => void;
  onClose: () => void;
  onChoose: (action: StatusMenuAction) => void;
}) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when this menu goes.
  useEffect(() => onClosed, []);
  return <BarDropdown entries={entries} x={right} alignRight room={room} fromKeys={fromKeys} onSide={onSide} onClose={onClose} onChoose={onChoose} />;
}

/**
 * What a screen reader says as the bar's ring moves (bar-keys.ts): the
 * ring is drawn on the bar's surface, but the keyboard is this one's, so
 * the stop's name is spoken from here. Only on a host that takes
 * accessibility props.
 */
function BarAnnouncer({ label, accessible }: { label: string | null; accessible: () => boolean }) {
  if (label === null || !accessible()) return null;
  return (
    <View
      testID="bar-announcer"
      accessibilityRole="status"
      accessibilityLiveRegion="polite"
      accessibilityLabel={`${label}, menu bar`}
      style={{ position: "absolute", left: 0, top: 0, width: 1, height: 1, opacity: 0 }}
    >
      <Text style={{ fontSize: SPOKEN.size }}>{`${label}, menu bar`}</Text>
    </View>
  );
}

type LayerSurface = Exclude<NonNullable<NativeHostOptions["surface"]>, { role: "lock" }>;

/** The surface: everything under the menu bar, which stays clickable (a click on another title switches menus). */
export const POPOVER_SURFACE: LayerSurface = {
  layer: "overlay",
  anchor: ["top", "bottom", "left", "right"],
  // Over the Dock too, and not pushed down by the menu bar's own zone.
  exclusiveZone: -1,
  margin: { top: MENU_BAR_HEIGHT },
  // Exclusive, so Esc and the arrows reach it as soon as it opens.
  keyboard: "exclusive",
  namespace: POPOVER_NAMESPACE,
};

/** The popover surface on the screen with this name (the compositor's choice without one), under the bar's row now (D1252). */
export function popoverSurface(output?: string): LayerSurface {
  const under = { ...POPOVER_SURFACE, margin: { top: barHeightNow() } };
  return output === undefined ? under : { ...under, output };
}

/** How far above the screen's bottom edge a Dock menu ends: the Dock's panel, then a little air. */
const DOCK_MENU_ABOVE = DOCK.margin + DOCK_HEIGHT + 6;

interface PopoverRootProps {
  controller: MenuController;
  /** The menus apps published; the open app menu follows its updates. */
  appMenus: AppMenuStore;
  controlCenter: Omit<ControlCenterProps, "page" | "onPage" | "onClose" | "onBattery">;
  notifications: NotificationStore;
  /** How much room the Dock takes at the bottom of that screen (the popover's own) now, asked at each draw (the Dock's settings can change). */
  dockInset: (output?: string) => number;
  /** Runs a chosen row (the popover closes first), with the app name the bar showed. */
  onChoose: (action: MenuAction, appName: string) => void;
  /** Runs a chosen row of a Dock icon's menu (the popover closes first). */
  onDockChoose: (action: DockMenuAction) => void;
  /** Runs a chosen row of a status item's menu (the popover closes first). */
  onStatusChoose: (action: StatusMenuAction) => void;
  /** A status item's menu closed, chosen from or not (a tray icon's dbusmenu wants to know). */
  onStatusClosed?: (key: string) => void;
  /** The agents' panel under their mark (agents-panel/agents-panel.tsx), drawn by its owner. */
  agentsPanel?: (props: { right: number; focus: string | null; close: () => void }) => ReactElement;
  /** Keep Awake's menu under its bean (keepawake/panel.tsx), drawn by its owner. */
  keepAwakeMenu?: (props: { right: number; close: () => void; escape: () => void }) => ReactElement;
  /** The battery panel's stores and what its rows do (battery/popover.tsx). */
  battery?: BatteryPopoverSources;
  /** "…"'s row of the status items that didn't fit (bar-overflow.tsx), drawn by its owner; `escape` is its Esc. */
  overflowRow?: (props: { right: number; keys: readonly string[]; close: () => void; escape: () => void }) => ReactElement;
  /** The desktop's menu at a point (desktop-menu.tsx), drawn by its owner, which knows the wallpaper and carries out its rows. */
  desktopMenu?: (props: { x: number; y: number; room: { width: number; height: number }; close: () => void; escape: () => void }) => ReactElement;
  /** The Metal host takes accessibility props (launcher/access.ts). */
  accessible?: () => boolean;
}

interface OpenMenuProps extends Pick<PopoverRootProps, "controller" | "onDockChoose" | "onStatusChoose" | "onStatusClosed"> {
  popover: NonNullable<ReturnType<typeof useMenus>["popover"]>;
  /** The open menu's rows, when it is one of the bar's. */
  entries: readonly MenuEntry[];
  room: { width: number; height: number };
  /** The keyboard came from the bar's ring. */
  fromKeys: boolean;
  onChoose: (action: MenuAction) => void;
}

/** The open menu, when the popover is one: the bar's, a Dock icon's, or a status item's. Choosing a row closes it first. */
function TitleDropdown({ popover, entries, room, fromKeys: fromBar, controller, onChoose, onDockChoose, onStatusChoose, onStatusClosed }: OpenMenuProps) {
  const close = () => controller.close();
  return (
    <>
      {popover.kind === "menu" && (
        <BarDropdown
          key={popover.id}
          entries={entries}
          x={popover.x}
          room={room}
          fromKeys={fromBar}
          onSide={(toward) => controller.side(toward)}
          onClose={() => controller.back()}
          onChoose={(action) => {
            close();
            onChoose(action);
          }}
        />
      )}
      {popover.kind === "dock-menu" && (
        <BarDropdown
          entries={popover.entries}
          x={popover.x}
          above={popover.above ?? DOCK_MENU_ABOVE}
          room={room}
          onClose={close}
          onChoose={(action) => {
            close();
            onDockChoose(action);
          }}
        />
      )}
      {popover.kind === "status-menu" && (
        <StatusDropdown
          key={popover.key}
          entries={popover.entries}
          right={popover.right}
          room={room}
          fromKeys={fromBar}
          onSide={(toward) => controller.side(toward)}
          onClosed={() => onStatusClosed?.(popover.key)}
          onClose={() => controller.back()}
          onChoose={(action) => {
            close();
            onStatusChoose(action);
          }}
        />
      )}
    </>
  );
}

/** The panels their owners draw: the agents' (it closes for Esc only: its rows close the menus themselves, handoff-shell.tsx), Keep Awake's menu, "…"'s row, the desktop's menu. */
function OwnedPanel({
  popover,
  owned,
  room,
  close,
  back,
}: {
  popover: ReturnType<typeof useMenus>["popover"];
  owned: Pick<PopoverRootProps, "agentsPanel" | "keepAwakeMenu" | "overflowRow" | "desktopMenu">;
  room: { width: number; height: number };
  close: () => void;
  back: () => void;
}): ReactElement | null {
  if (popover?.kind === "desktop-menu") return owned.desktopMenu?.({ x: popover.x, y: popover.y, room, close, escape: back }) ?? null;
  if (popover?.kind === "agents") return owned.agentsPanel?.({ right: popover.right, focus: popover.focus, close: back }) ?? null;
  if (popover?.kind === "keep-awake") return owned.keepAwakeMenu?.({ right: popover.right, close, escape: back }) ?? null;
  if (popover?.kind === "overflow") return owned.overflowRow?.({ right: popover.right, keys: popover.keys, close, escape: back }) ?? null;
  return null;
}

/** What a player plays, for the Now Playing tile (CC-7): the widgets' source, unless Control Center was given one. */
const withMedia = (props: PopoverRootProps["controlCenter"], hub: ReturnType<typeof widgetHub>): { media?: NonNullable<ControlCenterProps["media"]> } =>
  props.media === undefined && hub ? { media: hub.media } : {};

export function PopoverRoot({
  controller,
  appMenus,
  controlCenter,
  notifications,
  dockInset,
  onChoose,
  onDockChoose,
  onStatusChoose,
  onStatusClosed,
  battery,
  accessible = () => false,
  ...owned
}: PopoverRootProps) {
  // The surface's size (the screen under the bar): the battery panel and the menus stay inside it.
  const [room, setRoom] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  const width = room.width > 0 ? room.width : null;
  const { popover, context, appName, output, bar } = useMenus(controller);
  const app = useAppMenus(appMenus);
  const entries = popover?.kind === "menu" && context ? buildMenu(popover.id, { ...context, app }) : [];
  const close = () => controller.close();
  // Esc: back to the bar when the keyboard came from it (bar-keys.ts), else closed.
  const back = () => controller.back();
  const area = { store: notifications, dockInset: dockInset(output), screenWidth: width, onClose: close, onEscape: back, hub: widgetHub(), openerOf };
  // The app took down the menu that is open (it quit, or changed its menus): close it.
  const vanished = popover?.kind === "menu" && popover.id.startsWith("app:") && entries.length === 0;
  useEffect(() => {
    if (vanished) controller.close();
  }, [vanished, controller]);
  return (
    <View
      style={{ flex: 1 }}
      onLayout={(bounds) =>
        setRoom((now) => (now.width === bounds.width && now.height === bounds.height ? now : { width: bounds.width, height: bounds.height }))
      }
      // The keys no open menu or panel takes: the bar's, while its ring is there (a panel without keys of its own: Esc).
      onWindowKeyDown={(event) => (popover === null ? controller.barKey(event.key) : event.key === "escape" && back())}
    >
      <View
        accessibilityRole="group"
        accessibilityLabel="Close"
        testID="popover-backdrop"
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
        onPress={close}
        // A right click closes it too, and goes on to what it covers there (the Dock): that place's menu opens.
        onContextMenu={(event) => controller.passRightClick(output, event.x, room.height - event.y)}
      />
      {popover === null && bar !== undefined && <BarAnnouncer label={controller.labelOf(bar)} accessible={accessible} />}
      {popover !== null && (
        <TitleDropdown
          popover={popover}
          entries={entries}
          room={room}
          fromKeys={bar !== undefined}
          controller={controller}
          onChoose={(action) => onChoose(action, appName ?? "Desktop")}
          onDockChoose={onDockChoose}
          onStatusChoose={onStatusChoose}
          onStatusClosed={onStatusClosed}
        />
      )}
      {popover?.kind === "control-center" && (
        <ControlCenterPanel
          {...controlCenter}
          {...withMedia(controlCenter, area.hub)}
          page={popover.page}
          {...(output === undefined ? {} : { screen: output })}
          onPage={(page) => controller.setControlPage(page)}
          onBattery={() => controller.showBatteryFromControlCenter()}
          // Its onClose is Esc on its tiles.
          onClose={back}
        />
      )}
      {popover?.kind === "battery" && battery && <BatteryPopover sources={battery} right={popover.right} screenWidth={width} close={close} onEscape={back} />}
      <OwnedPanel popover={popover} owned={owned} room={room} close={close} back={back} />
      {popover?.kind === "notification-center" && <NotificationArea {...area} startEditing={popover.editing === true} />}
      {popover?.kind === "banner-more" && <BannerMore store={notifications} at={popover} width={room.width} onClose={close} />}
    </View>
  );
}
