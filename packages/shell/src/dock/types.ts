/** The Dock's public types: what its icons' menus ask the shell to do. */

import type { DockSettings } from "./settings.ts";

export type DockMenuAction =
  /** Bring a window forward (restoring it if minimized); `window` is a toplevel id. */
  | { kind: "focus"; window: number }
  | { kind: "pin"; appId: string }
  | { kind: "unpin"; appId: string }
  | { kind: "open"; appId: string }
  /** Hide the app's windows; `key` is the entry's (layout.ts `appKey`). */
  | { kind: "hide"; key: string }
  /**
   * Quit the app: every window whose `key` (layout.ts `appKey`) is the
   * entry's is asked to close. `windows` are its toplevel ids, used only
   * when the compositor cannot name them (controller.ts).
   */
  | { kind: "quit"; key: string; windows: readonly number[] }
  /** Change the Dock's own settings (settings/settings.ts). */
  | { kind: "dock-prefs"; change: Partial<DockSettings> }
  /** Open System Settings on the Desktop & Dock pane. */
  | { kind: "dock-settings" }
  /** Open the Trash in Files (DK-4). */
  | { kind: "trash-open" }
  /** Empty the Trash, once the person said yes (DK-4, UI-5). */
  | { kind: "trash-empty" }
  /** Another maker's icon on Dashi's milk or as it is: the person's choice for that app (IC-8). */
  | { kind: "app-icon"; icon: string; treatment: "glass" | "as-is" };

/** A window as the taskbar's pictures show it: the compositor's number for it, its title, whether it shows now. */
export interface PictureWindow {
  id: number;
  title: string;
  /** On the Space that shows and not minimized: only such a window can be peeked at. */
  shown: boolean;
}

/** A picture's place on the taskbar's surface, in its pixels from the surface's top left. */
export interface PicturePlace {
  window: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What the taskbar's hover pictures ask of the compositor (design.html AN-5, D1033); the shell's boot answers. */
export interface PictureHost {
  /** The windows of the app whose Dock key is `key`, as the compositor numbers them, oldest first. */
  windows(key: string): Promise<PictureWindow[]>;
  /** Each window's live picture at its place on the surface `surfaceHeight` tall, on `output`; none clears them. */
  show(places: readonly PicturePlace[], surfaceHeight: number, output: string | undefined): void;
  /** That window alone, the others glass; null: every window as it is. */
  peek(window: number | null): void;
  focus(window: number): void;
  close(window: number): void;
}
