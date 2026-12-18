/**
 * The desktop's menu, wired (menus/desktop-menu.tsx, D1733): the compositor
 * says where a right press landed on the bare wallpaper (`desktop-press`),
 * the menu opens there on that screen's popover, and its rows open
 * Settings' Wallpaper or Displays, the notification area with its widgets
 * in edit, pause a video wallpaper, or show the desktop.
 */

import type { Compositor, CompositorWindow } from "../../compositor/index.ts";
import { DesktopDropdown, type DesktopMenuAction, type Menus } from "../../menus/index.ts";
import type { LiveWallpaperController } from "../../wallpaper/index.ts";
import type { Look } from "../look.ts";
import type { LateParts } from "../parts.ts";
import type { Late } from "../services.ts";
import type { SettingsWindows } from "../settings.ts";

interface DesktopMenuNeeds {
  compositor: Compositor | null;
  /** The menus, once they are up. */
  menus: () => Menus;
  /** The video wallpaper's pausing, once it is up. */
  live: () => LiveWallpaperController | null;
  openSettings: (pane: "wallpaper" | "displays") => void;
}

/** What the menu needs of the session's parts (boot/menus.tsx's). */
export function desktopMenuNeeds(parts: {
  compositor: Compositor | null;
  look: Look;
  settingsWindows: SettingsWindows;
  late: Late<LateParts>;
}): DesktopMenuNeeds {
  return {
    compositor: parts.compositor,
    menus: () => parts.late.get("menus"),
    live: () => parts.look.state.liveWallpaper,
    openSettings: (pane) => parts.settingsWindows.settingsApp.open(pane),
  };
}

/** The windows on screen now (not minimized, hidden or on a Space that doesn't show), one per app: hiding one hides its app. */
export function shownApps(windows: readonly CompositorWindow[]): CompositorWindow[] {
  const seen = new Set<string>();
  return windows.filter((window) => {
    const app = `${window.appId}\n${window.pid ?? ""}`;
    if (window.state !== "normal" || window.frame === null || seen.has(app)) return false;
    seen.add(app);
    return true;
  });
}

/** Carries out a row. Show Desktop hides every app on screen; the Dock, or Show All, brings each back. */
export async function runDesktopAction(action: DesktopMenuAction, needs: DesktopMenuNeeds, output?: string): Promise<void> {
  switch (action) {
    case "wallpaper":
      return needs.openSettings("wallpaper");
    case "displays":
      return needs.openSettings("displays");
    case "widgets":
      return needs.menus().controller.openPopover({ kind: "notification-center", editing: true }, output, "Desktop");
    case "pause-wallpaper": {
      const live = needs.live();
      return live?.hold(!live.isHeld());
    }
    case "show-desktop": {
      const compositor = needs.compositor;
      if (!compositor) return;
      for (const window of shownApps(await compositor.windows())) await compositor.hide({ window: window.id });
    }
  }
}

/** The menu as the popover draws it (menus' `desktopMenu`). */
export function desktopMenuPanel(needs: DesktopMenuNeeds) {
  return ({ x, y, room, close, escape }: { x: number; y: number; room: { width: number; height: number }; close: () => void; escape: () => void }) => {
    const live = needs.live();
    const output = needs.menus().controller.getSnapshot().output;
    return (
      <DesktopDropdown
        x={x}
        y={y}
        room={room}
        video={live?.isVideo() ? { paused: live.isHeld() } : null}
        close={close}
        escape={escape}
        run={(action) => void runDesktopAction(action, needs, output).catch((error) => console.error(`dashi-shell: the desktop's “${action}” failed:`, error))}
      />
    );
  };
}

/** Opens the menu where the compositor says the desktop was right-pressed; the popover's surface starts under the bar. */
export function listenDesktopPress(compositor: Compositor | null, menus: Menus, barHeight: () => number): () => void {
  if (!compositor) return () => {};
  return compositor.on((event) => {
    if (event.event === "desktop-press")
      void menus.controller.openPopover({ kind: "desktop-menu", x: event.x, y: Math.max(0, event.y - barHeight()) }, event.output, "Desktop");
  });
}
