/**
 * The panes in the sidebar, in order. Pure data: which pane a row opens, its
 * glyph on the row's knob, its colour, and the group it sits in
 * (docs/design.html, "Settings": the look of the desktop first, then three
 * plain labels; SE-18 and decisions.md D842 for the colours).
 */

import type { RistrettoName } from "@dashios/ui";

import {
  ACCESS,
  BATTERY,
  BELL,
  BLUETOOTH,
  CLOCK,
  CONTRAST,
  DISPLAY,
  DOCK,
  GLOBE,
  GPU,
  GRID,
  HISTORY,
  IMAGE,
  INFO,
  KEY,
  KEYBOARD,
  LOCK,
  MIC,
  MOUSE,
  PERSONA,
  PUZZLE,
  SHIELD,
  SPARK,
  TRACKPAD,
  USER,
  VOLUME,
  WIFI,
} from "./knob-glyphs.ts";

export type PaneId =
  | "recent"
  | "appearance"
  | "accessibility"
  | "wallpaper"
  | "displays"
  | "desktop-dock"
  | "control-center"
  | "extensions"
  | "keyboard"
  | "trackpad"
  | "mouse"
  | "date-time"
  | "language-region"
  | "lock-screen"
  | "notifications"
  | "passwords"
  | "agents"
  | "persona"
  | "voice"
  | "privacy"
  | "about"
  | "network"
  | "bluetooth"
  | "sound"
  | "battery"
  | "graphics"
  | "users";

/** The sidebar's groups: the desktop's look (no label), then Connect, This laptop, and You. */
export type PaneGroup = "look" | "connect" | "laptop" | "you";

/** Each group's label over its panes; the first has none. */
export const GROUP_LABELS: Readonly<Record<PaneGroup, string | null>> = { look: null, connect: "Connect", laptop: "This laptop", you: "You" };

export interface PaneInfo {
  id: PaneId;
  title: string;
  /** The glyph on its knob in the sidebar, and on its row in the launcher. */
  glyph: string;
  /**
   * Its colour (SE-18, D842): its tile's, and a Control Center tile's knob that is on wears the colour of the
   * pane it opens (CC-1, D841). The overlay grey for the panes of the machine itself.
   */
  colour: RistrettoName;
  group: PaneGroup;
  /** Listed only when the machine has it (the sidebar is told which: view.tsx). */
  optional?: true;
  /** Agents' pictures blank the window while it shows (agents/secrets/vault-view.ts): Settings never reopens on it. */
  private?: true;
}

/**
 * As the approved design lists them, in sentence case (VO-1; SE-16: the
 * network pane is Network, Wi-Fi a search word): Appearance, then
 * Accessibility, one click from the top (D1164), to Control Center and Extensions (D1560), then Connect (Network, Bluetooth, Sound), This laptop (Battery &
 * power, Graphics,
 * Keyboard, Trackpad), You (Users, Passwords, Agents, Privacy). The panes it
 * didn't draw join the group they belong to, after the drawn ones:
 * Notifications with the desktop, Mouse and About with the laptop, Lock
 * screen, Date & time, Language & region and Recently changed with you.
 */
export const PANES: readonly PaneInfo[] = [
  { id: "appearance", title: "Appearance", glyph: CONTRAST, colour: "lavender", group: "look" },
  { id: "accessibility", title: "Accessibility", glyph: ACCESS, colour: "sapphire", group: "look" },
  { id: "wallpaper", title: "Wallpaper", glyph: IMAGE, colour: "teal", group: "look" },
  { id: "displays", title: "Displays", glyph: DISPLAY, colour: "blue", group: "look" },
  { id: "desktop-dock", title: "Dock & Taskbar", glyph: DOCK, colour: "sky", group: "look" },
  { id: "control-center", title: "Quick controls", glyph: GRID, colour: "overlay", group: "look" },
  // What you added to Dashi, after Quick controls as the approved board draws it (Extensions.dc.html; D1560).
  { id: "extensions", title: "Extensions", glyph: PUZZLE, colour: "teal", group: "look" },
  { id: "notifications", title: "Notifications", glyph: BELL, colour: "red", group: "look" },
  { id: "network", title: "Network", glyph: WIFI, colour: "sapphire", group: "connect" },
  { id: "bluetooth", title: "Bluetooth", glyph: BLUETOOTH, colour: "blue", group: "connect" },
  { id: "sound", title: "Sound", glyph: VOLUME, colour: "pink", group: "connect" },
  { id: "battery", title: "Battery & power", glyph: BATTERY, colour: "green", group: "laptop" },
  { id: "graphics", title: "Graphics", glyph: GPU, colour: "green", group: "laptop", optional: true },
  { id: "keyboard", title: "Keyboard", glyph: KEYBOARD, colour: "overlay", group: "laptop" },
  { id: "trackpad", title: "Trackpad", glyph: TRACKPAD, colour: "overlay", group: "laptop" },
  { id: "mouse", title: "Mouse", glyph: MOUSE, colour: "overlay", group: "laptop" },
  { id: "about", title: "About", glyph: INFO, colour: "overlay", group: "laptop" },
  { id: "users", title: "Users", glyph: USER, colour: "overlay", group: "you" },
  { id: "passwords", title: "Passwords", glyph: KEY, colour: "yellow", group: "you", private: true },
  { id: "agents", title: "Agents", glyph: SPARK, colour: "mauve", group: "you" },
  { id: "privacy", title: "Privacy", glyph: SHIELD, colour: "maroon", group: "you" },
  { id: "persona", title: "Your Dashi", glyph: PERSONA, colour: "rosewater", group: "you" },
  { id: "voice", title: "Voice", glyph: MIC, colour: "flamingo", group: "you" },
  { id: "lock-screen", title: "Lock screen", glyph: LOCK, colour: "overlay", group: "you" },
  { id: "date-time", title: "Date & time", glyph: CLOCK, colour: "peach", group: "you" },
  { id: "language-region", title: "Language & region", glyph: GLOBE, colour: "sapphire", group: "you" },
  { id: "recent", title: "Recently changed", glyph: HISTORY, colour: "overlay", group: "you" },
];

export const FIRST_PANE: PaneId = "appearance";

/** A pane's colour (SE-18): what its tile and a Control Center tile that opens it wear. */
export function paneColour(id: PaneId): RistrettoName {
  return PANES.find((pane) => pane.id === id)?.colour ?? "overlay";
}

export function isPaneId(value: unknown): value is PaneId {
  return PANES.some((pane) => pane.id === value);
}

/** Whether a pane's window is blanked in agents' pictures while it shows (Passwords). */
export function isPrivatePane(id: PaneId): boolean {
  return PANES.some((pane) => pane.id === id && pane.private === true);
}

/** A pane's title, the heading of its page or the toolbar's text. */
export function paneTitle(id: PaneId): string {
  return PANES.find((pane) => pane.id === id)?.title ?? "";
}

/** Every pane is in the sidebar. */
export const SIDEBAR_PANES: readonly PaneInfo[] = PANES;

export interface SidebarGroup {
  group: PaneGroup;
  /** Its label; null for the first. */
  label: string | null;
  panes: PaneInfo[];
}

/** The sidebar as its groups, in order, each with its label; a group with no panes shown is left out. */
export function paneGroups(panes: readonly PaneInfo[] = SIDEBAR_PANES): SidebarGroup[] {
  const groups: SidebarGroup[] = [];
  for (const pane of panes) {
    const last = groups.at(-1);
    if (last && last.group === pane.group) last.panes.push(pane);
    else groups.push({ group: pane.group, label: GROUP_LABELS[pane.group], panes: [pane] });
  }
  return groups;
}

/**
 * Which pane is showing; `open` can switch it from outside (the menu, an agent).
 * It outlives the window: Settings reopens on the last pane, unless that pane
 * is private, then on the last one that wasn't (`reopen`), else Appearance.
 */
export class Nav {
  private current: PaneId = FIRST_PANE;
  private lastPublic: PaneId = FIRST_PANE;
  private readonly listeners = new Set<() => void>();

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): PaneId => this.current;

  select(pane: PaneId): void {
    if (!isPrivatePane(pane)) this.lastPublic = pane;
    if (pane === this.current) return;
    this.current = pane;
    for (const listener of this.listeners) listener();
  }

  /** The window opens again with no pane asked for: never straight onto a private one. */
  reopen(): void {
    if (isPrivatePane(this.current)) this.select(this.lastPublic);
  }
}
