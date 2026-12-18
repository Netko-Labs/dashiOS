/** The rows of Control Center and Desktop & Dock. */

import { DOCK_STYLES } from "../../../dock/settings.ts";
import { DESKTOPS, DISPLAY, DOCK, GRID, IMAGE, SCROLL, SLIDERS } from "../../../shared/settings/index.ts";
import type { ChoiceOption, RowDef } from "../types.ts";
import { choiceSchema, dockSetting, storedSwitch } from "../values.ts";

const DOCK_STYLE_OPTIONS: readonly ChoiceOption[] = [
  { value: "dock", label: "Dock" },
  { value: "taskbar", label: "Taskbar" },
];
export const DESKTOP_ROWS = [
  {
    id: "control-center/edit",
    glyph: GRID,
    title: "Edit the layout",
    name: "Edit Quick controls",
    detail: "Move, resize and add controls: the same as right-clicking the panel.",
    keywords: ["edit controls", "tiles", "customize", "add controls", "remove controls"],
    kind: "action",
  },
  {
    id: "control-center/sliders",
    glyph: SLIDERS,
    title: "Sliders",
    name: "Quick controls sliders",
    detail: "The volume and brightness sliders: standing side by side, or lying across the panel.",
    keywords: ["tall", "flat", "volume slider", "brightness slider"],
    kind: "choice",
    options: [
      { value: "tall", label: "Tall pair" },
      { value: "flat", label: "Flat" },
    ],
  },
  {
    id: "control-center/applets",
    title: "Applets’ tiles",
    detail: "Which of each applet’s tiles are here: chosen in Settings › Extensions.",
    keywords: ["applet controls", "applets", "applet tiles"],
    kind: "value",
  },

  {
    id: "desktop-dock/style",
    glyph: IMAGE,
    title: "Style",
    name: "Dock style",
    detail: "The Dock floats above the bottom edge; the taskbar fills it, an icon for each app.",
    keywords: ["dock", "taskbar"],
    kind: "choice",
    stack: true,
    options: DOCK_STYLE_OPTIONS,
    value: dockSetting("style", choiceSchema(DOCK_STYLES.map((value) => ({ value, label: value })))),
    agent: "dock_style",
  },
  {
    id: "desktop-dock/autohide",
    glyph: SCROLL,
    title: "Automatically hide and show",
    name: "Automatically hide and show the Dock",
    detail: "The Dock slides away and gives its room back to windows. Push the pointer against the bottom edge to bring it back.",
    keywords: ["dock", "autohide", "hide dock"],
    kind: "switch",
    value: dockSetting("autohide", { type: "boolean" }),
    agent: "dock_autohide",
  },
  {
    id: "desktop-dock/magnify",
    glyph: DOCK,
    title: "Magnification",
    name: "Dock magnification",
    detail: "The icon under the pointer grows, and its neighbours a little. Off while Reduce Motion is on.",
    keywords: ["dock", "magnify", "magnification", "zoom icons"],
    kind: "switch",
    value: dockSetting("magnify", { type: "boolean" }),
  },
  {
    id: "desktop-dock/show-dock",
    glyph: DOCK,
    title: "Show the Dock",
    detail: "With it off, there is no Dock, and windows reach the bottom edge.",
    keywords: ["dock", "taskbar"],
    kind: "switch",
    value: dockSetting("visible", { type: "boolean" }),
  },
  {
    id: "desktop-dock/go-to-app-desktop",
    glyph: DESKTOPS,
    title: "Go to an app's desktop",
    detail: "Opening an app goes to the desktop its window is on, instead of bringing the window to you.",
    keywords: ["spaces", "desktops", "switch desktop"],
    kind: "switch",
    value: storedSwitch("spaces", "switchOnActivate", true),
  },
  {
    id: "desktop-dock/full-screen-desktop",
    glyph: DISPLAY,
    title: "Give full-screen apps their own desktop",
    detail: "A game or video in full screen gets a desktop next to yours, and comes back when it leaves.",
    keywords: ["full screen", "fullscreen", "full-screen apps", "games"],
    kind: "switch",
    value: storedSwitch("spaces", "fullscreenDesktop", true),
  },
  {
    id: "desktop-dock/desktops-per-screen",
    glyph: DISPLAY,
    title: "Each screen has its own Desktops",
    detail: "Switching or going full screen on one leaves the others where they are",
    keywords: ["spaces", "desktops", "screens", "displays", "monitors", "workspaces", "per screen", "independent"],
    kind: "switch",
    value: storedSwitch("spaces", "perScreen", true),
    agent: "desktops_per_screen",
  },
] as const satisfies readonly RowDef[];
