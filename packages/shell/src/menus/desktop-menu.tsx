/**
 * The desktop's menu: a right press on the bare wallpaper (the compositor
 * draws it, so it has no surface of its own; IPC `desktop-press`) opens it
 * at the pointer on the popover's surface, as the approved mockup draws it
 * (v10 menus, 6; D1733): Change Wallpaper, Edit Widgets, Display Settings,
 * Show Desktop, and Pause Wallpaper above Show Desktop while the wallpaper
 * is a video. No "…": each opens Settings or the widget editor, not a sheet.
 */

import type { Size } from "@dashios/ui";
import { BarDropdown } from "./lib/view.tsx";
import type { DesktopMenuAction, MenuEntry } from "./types.ts";

/** What the menu knows of the wallpaper: none, or a video, playing or paused by the person. */
export type DesktopVideo = { paused: boolean } | null;

const row = (label: string, action: DesktopMenuAction): MenuEntry<DesktopMenuAction> => ({ kind: "item", label, action });

/** The rows, with Pause (or Resume) Wallpaper while the wallpaper is a video. */
export function desktopEntries(video: DesktopVideo): MenuEntry<DesktopMenuAction>[] {
  return [
    row("Change Wallpaper", "wallpaper"),
    row("Edit Widgets", "widgets"),
    { kind: "separator" },
    row("Display Settings", "displays"),
    { kind: "separator" },
    ...(video === null ? [] : [row(video.paused ? "Resume Wallpaper" : "Pause Wallpaper", "pause-wallpaper")]),
    row("Show Desktop", "show-desktop"),
  ];
}

/** The menu at `x`, `y` on the popover's surface (`room` big); a chosen row closes it, then runs. */
export function DesktopDropdown({
  x,
  y,
  room,
  video,
  close,
  escape,
  run,
}: {
  x: number;
  y: number;
  room: Size;
  video: DesktopVideo;
  close: () => void;
  escape: () => void;
  run: (action: DesktopMenuAction) => void;
}) {
  return (
    <BarDropdown
      entries={desktopEntries(video)}
      x={x}
      at={{ x, y }}
      room={room}
      onClose={escape}
      onChoose={(action) => {
        close();
        run(action);
      }}
    />
  );
}
