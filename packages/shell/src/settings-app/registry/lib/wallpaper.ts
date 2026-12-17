/** The rows of Wallpaper (Appearance's are ../appearance.ts). */

import { BATTERY, CLOCK, CONTRAST, DISPLAY, IMAGE, LOCK, MOTION, SUN } from "../../../shared/settings/index.ts";
import { DEFAULT_WALLPAPER_MODE } from "../../../wallpaper/catalog.ts";
import type { Binding, ChoiceOption, RowDef } from "../types.ts";
import { storedChoice, storedSwitch } from "../values.ts";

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
const PRINT_STYLE_OPTIONS = [
  { value: "static", label: "Static" },
  { value: "live", label: "Live" },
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
export const WALLPAPER_ROWS = [
  {
    id: "wallpaper/add-photo",
    glyph: IMAGE,
    title: "Add a photo",
    name: "Add a photo or a video as wallpaper",
    detail: "A photo or a video from your files; it stays where it is.",
    keywords: ["photo", "picture", "video wallpaper"],
    kind: "action",
  },
  {
    id: "wallpaper/style",
    glyph: MOTION,
    title: "Wallpaper style",
    name: "Yuzu wallpaper style",
    detail: "Choose a still or animated Yuzu print.",
    keywords: ["live wallpaper", "static wallpaper", "motion", "animated wallpaper"],
    kind: "choice",
    options: PRINT_STYLE_OPTIONS,
    value: storedChoice("wallpaper", "style", "static", PRINT_STYLE_OPTIONS, { unset: "static" }),
  },
  {
    id: "wallpaper/follow",
    glyph: CONTRAST,
    title: "Follow Light and Dark",
    detail: "Match the wallpaper to Appearance.",
    keywords: ["dark wallpaper", "light wallpaper", "dynamic wallpaper", "appearance"],
    kind: "switch",
    value: FOLLOW,
  },
  {
    id: "wallpaper/look",
    glyph: SUN,
    title: "Look",
    name: "Wallpaper look",
    detail: "Keep this look by day and by night.",
    kind: "choice",
    options: WALLPAPER_LOOK_OPTIONS,
    value: storedChoice("wallpaper", "look", "light", WALLPAPER_LOOK_OPTIONS),
  },
  {
    id: "wallpaper/lock-screen",
    glyph: LOCK,
    title: "Show on the lock screen",
    name: "Show the wallpaper on the lock screen",
    detail: "When off, the lock screen shows Tidepool.",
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
    name: "Pause live wallpapers on battery",
    detail: "Motion also pauses when the desktop is covered, locked or off.",
    kind: "switch",
    value: storedSwitch("wallpaper", "pauseOnBattery", true),
  },
] as const satisfies readonly RowDef[];
