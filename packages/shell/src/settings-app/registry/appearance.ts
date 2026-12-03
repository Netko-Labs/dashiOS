/**
 * The rows of Appearance, Accessibility and Wallpaper. Accessibility's (D1164) keep their place in this list, so the
 * agents' settings keep their order; a row's pane is its id's first part.
 */

import { ACCENT_CHOICES, accentLabel, DEFAULT_ACCENT, DEFAULT_TEXT_SIZE, isAccentName, TEXT_SIZES } from "@dashi/ui";
import { CORNER_NAMES, type CornerName, DEFAULT_CORNERS, DEFAULT_POINTER_SIZE, POINTER_SIZES } from "../../shared/appearance/index.ts";
import {
  BATTERY,
  CLOCK,
  CONTRAST,
  CORNER,
  DISPLAY,
  IMAGE,
  LOCK,
  MOON,
  MOTION,
  POINTER,
  RING,
  SLIDERS,
  SUN,
  TEXT,
  TOGGLE,
} from "../../shared/settings/index.ts";
import { DEFAULT_WALLPAPER_MODE } from "../../wallpaper/catalog.ts";
import type { Binding, ChoiceOption, RowDef } from "./types.ts";
import { choiceSchema, flag, storedChoice, storedSwitch } from "./values.ts";

const CORNER_LABELS: Record<CornerName, string> = { none: "None", small: "Small", medium: "Medium", large: "Large" };
export const CORNER_OPTIONS: readonly ChoiceOption[] = CORNER_NAMES.map((value) => ({ value, label: CORNER_LABELS[value] }));
const POINTER_LABELS: Record<(typeof POINTER_SIZES)[number], string> = { 24: "Standard", 32: "Large", 40: "Larger", 48: "Largest" };
const POINTER_OPTIONS: readonly ChoiceOption[] = POINTER_SIZES.map((value) => ({ value, label: POINTER_LABELS[value] }));
/** In TEXT_SIZES' order. */
const TEXT_LABELS = ["Default", "Large", "Larger", "Largest"] as const;
const TEXT_OPTIONS: readonly ChoiceOption[] = TEXT_SIZES.map((value, index) => ({ value, label: TEXT_LABELS[index] ?? `${value}×` }));
const WALLPAPER_MODE_OPTIONS: readonly ChoiceOption[] = [
  { value: "fill", label: "Fill" },
  { value: "fit", label: "Fit" },
  { value: "center", label: "Center" },
];
/** The look Dashi's wallpaper keeps while it doesn't follow Light and Dark. */
const WALLPAPER_LOOK_OPTIONS: readonly ChoiceOption[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];
const followFile = storedSwitch("wallpaper", "follow", true);
/**
 * Follow Light and Dark (WP-3). Turned off, it keeps the look showing now (nothing moves on screen; the Look row
 * changes it); turned on, the kept look goes with it.
 */
const FOLLOW: Binding = {
  ...followFile,
  set: (stores, value) => {
    const look = stores.flags.getSnapshot().dark ? "dark" : "light";
    stores.settings.patch("wallpaper", value === true ? { follow: undefined, look: undefined } : { follow: false, look });
  },
};
/** The accent's ten, as agents and links name them (CO-10): Ristretto's names, mauve first. */
export const ACCENT_OPTIONS: readonly ChoiceOption[] = ACCENT_CHOICES.map((name) => ({ value: name, label: accentLabel(name) }));

/** `appearance.accent`: mauve, the default, is no setting. */
const ACCENT: Binding = {
  schema: choiceSchema(ACCENT_OPTIONS),
  key: "appearance.accent",
  fallback: DEFAULT_ACCENT,
  get: (stores) => {
    const accent: unknown = stores.settings.getSnapshot().data.appearance.accent;
    return isAccentName(accent) ? accent : DEFAULT_ACCENT;
  },
  set: (stores, value) => {
    stores.settings.patch("appearance", { accent: isAccentName(value) && value !== DEFAULT_ACCENT ? value : undefined });
  },
};
/** Other apps' icons (IC-8): on glass (the default) or as they are. */
const OTHER_ICON_OPTIONS: readonly ChoiceOption[] = [
  { value: "glass", label: "On glass" },
  { value: "as-is", label: "As they are" },
];
export const APPEARANCE_ROWS = [
  {
    id: "appearance/dark-mode",
    glyph: CONTRAST,
    title: "Dark Mode",
    detail: "The shell and apps repaint dark.",
    keywords: ["dark", "light mode", "theme", "night mode", "auto"],
    kind: "switch",
    value: flag("dark"),
    agent: "dark_mode",
  },
  {
    id: "appearance/accent",
    glyph: CONTRAST,
    title: "Accent colour",
    detail: "Switches, the selection, chosen pills and counts.",
    keywords: ["accent", "accent color", "accent colour", "color", "colour", "highlight color", "selection color", "theme color", ...ACCENT_CHOICES],
    kind: "choice",
    stack: true,
    options: ACCENT_OPTIONS,
    value: ACCENT,
    agent: "accent_colour",
  },
  {
    id: "appearance/automatic",
    glyph: MOON,
    title: "Automatic",
    detail: "Dark from 7 PM to 7 AM.",
    keywords: ["auto", "schedule", "evening", "night", "sunset"],
    kind: "switch",
    value: storedSwitch("appearance", "auto", false),
  },
  {
    id: "appearance/window-corners",
    glyph: CORNER,
    title: "Window corners",
    detail: "How round windows are, app content included.",
    keywords: ["corners", "round", "radius"],
    kind: "choice",
    stack: true,
    options: CORNER_OPTIONS,
    value: storedChoice("appearance", "cornerRadius", DEFAULT_CORNERS, CORNER_OPTIONS),
    agent: "window_corners",
  },
  {
    id: "appearance/highlight-active-window",
    glyph: RING,
    title: "Highlight the active window",
    detail: "A ring in the accent color around the window you're typing in.",
    keywords: ["active window", "focus ring", "highlight"],
    kind: "switch",
    value: storedSwitch("appearance", "highlightActiveWindow", false),
    agent: "highlight_active_window",
  },
  {
    id: "appearance/pointer-size",
    glyph: POINTER,
    title: "Pointer size",
    detail: "On every screen and at every scale. Apps that draw their own pointer follow when they next open.",
    keywords: ["cursor size", "bigger pointer", "larger pointer", "cursor"],
    kind: "choice",
    stack: true,
    options: POINTER_OPTIONS,
    value: storedChoice("appearance", "pointerSize", DEFAULT_POINTER_SIZE, POINTER_OPTIONS),
    agent: "pointer_size",
  },
  {
    id: "accessibility/text-size",
    glyph: TEXT,
    title: "Text size",
    detail: "The menu bar, windows, Settings and the launcher, and apps that follow GNOME's text size.",
    keywords: ["font size", "bigger text", "larger text", "smaller text"],
    kind: "choice",
    stack: true,
    options: TEXT_OPTIONS,
    value: storedChoice("appearance", "textSize", DEFAULT_TEXT_SIZE, TEXT_OPTIONS),
    agent: "text_size",
  },
  {
    id: "accessibility/reduce-motion",
    glyph: MOTION,
    title: "Reduce motion",
    detail: "Windows open, close, minimize, and move without animation.",
    keywords: ["animations", "motion"],
    kind: "switch",
    value: storedSwitch("appearance", "reduceMotion", false),
    agent: "reduce_motion",
  },
  {
    id: "accessibility/reduce-transparency",
    glyph: SLIDERS,
    title: "Reduce transparency",
    detail: "Menus, the bar and the Dock turn solid.",
    keywords: ["transparency", "glass", "blur", "frosted", "solid"],
    kind: "switch",
    value: storedSwitch("appearance", "reduceTransparency", false),
    agent: "reduce_transparency",
  },
  {
    id: "accessibility/increase-contrast",
    glyph: CONTRAST,
    title: "Increase contrast",
    detail: "Glass, cards and controls keep an edge you can see.",
    keywords: ["contrast", "high contrast", "edges", "borders", "outlines", "low vision", "accessibility"],
    kind: "switch",
    value: storedSwitch("appearance", "increaseContrast", false),
  },
  {
    id: "accessibility/words-and-shapes",
    glyph: TOGGLE,
    title: "Add words and shapes",
    detail: "Switches show a bar or a ring; tiles that are on, a tick.",
    keywords: ["on off labels", "switch labels", "shapes", "tick", "colour blind", "color blind", "accessibility"],
    kind: "switch",
    value: storedSwitch("appearance", "wordsAndShapes", false),
  },
  {
    id: "appearance/tint-glass",
    glyph: IMAGE,
    title: "Tint glass with the wallpaper",
    detail: "Glass takes a little of the colour behind it.",
    keywords: ["glass", "tint", "wallpaper color", "vibrancy"],
    kind: "switch",
    value: storedSwitch("appearance", "tintGlass", true),
    agent: "tint_glass",
  },
  {
    id: "appearance/other-icons",
    glyph: DISPLAY,
    title: "Other apps' icons",
    detail: "On Dashi's milk glass, at one size with Dashi's own; or as their makers drew them.",
    keywords: ["icons", "app icons", "other apps", "third-party", "squircle", "glass", "as they are"],
    kind: "choice",
    options: OTHER_ICON_OPTIONS,
    value: storedChoice("appearance", "otherIcons", "glass", OTHER_ICON_OPTIONS),
  },
  {
    id: "appearance/glass-for-apps",
    glyph: DISPLAY,
    title: "Glass for other apps",
    detail: "Apps that aren't Dashi's may blur what is behind them where they ask.",
    keywords: ["glass", "blur", "apps", "transparency"],
    kind: "switch",
    value: storedSwitch("appearance", "glassForApps", true),
    agent: "glass_for_apps",
  },

  {
    id: "wallpaper/add-photo",
    glyph: IMAGE,
    title: "Add a photo",
    name: "Add a photo or a video as wallpaper",
    detail: "A photo or a video from your files; it stays where it is.",
    keywords: ["photo", "picture", "video wallpaper", "live wallpaper"],
    kind: "action",
  },
  {
    id: "wallpaper/follow",
    glyph: CONTRAST,
    title: "Follow Light and Dark",
    detail: "Mochi and Riso each have a look for both",
    keywords: ["dark wallpaper", "light wallpaper", "dynamic wallpaper", "appearance"],
    kind: "switch",
    value: FOLLOW,
  },
  {
    id: "wallpaper/look",
    glyph: SUN,
    title: "Look",
    name: "Wallpaper look",
    detail: "The look Mochi or Riso keeps, by day and by night.",
    kind: "choice",
    options: WALLPAPER_LOOK_OPTIONS,
    value: storedChoice("wallpaper", "look", "light", WALLPAPER_LOOK_OPTIONS),
  },
  {
    id: "wallpaper/lock-screen",
    glyph: LOCK,
    title: "Show on the lock screen",
    name: "Show the wallpaper on the lock screen",
    detail: "Off, the lock shows Mochi.",
    keywords: ["lock screen wallpaper", "lock screen"],
    kind: "switch",
    value: storedSwitch("wallpaper", "lockScreen", true),
  },
  {
    id: "wallpaper/daily",
    glyph: CLOCK,
    title: "Change every day",
    name: "Change the wallpaper every day",
    detail: "Each morning the next of Dashi's wallpapers and your photos.",
    keywords: ["rotate wallpaper", "shuffle", "daily wallpaper"],
    kind: "switch",
    value: storedSwitch("wallpaper", "daily", false),
  },
  {
    id: "wallpaper/picture",
    glyph: DISPLAY,
    title: "Picture",
    name: "Wallpaper fit",
    detail: "Fill covers the screen and crops what does not fit; Fit shows all of the picture; Center leaves it at its size.",
    keywords: ["fill", "fit", "center"],
    kind: "choice",
    stack: true,
    options: WALLPAPER_MODE_OPTIONS,
    value: storedChoice("wallpaper", "mode", DEFAULT_WALLPAPER_MODE, WALLPAPER_MODE_OPTIONS),
  },
  {
    id: "wallpaper/pause-on-battery",
    glyph: BATTERY,
    title: "Pause on battery",
    name: "Pause a video wallpaper on battery",
    detail: "A video also stops while a window covers the screen, and while the screen is locked or off.",
    kind: "switch",
    value: storedSwitch("wallpaper", "pauseOnBattery", true),
  },
] as const satisfies readonly RowDef[];
