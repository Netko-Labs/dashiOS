/** The rows of Appearance, Wallpaper, Displays (Night Shift included), Control Center, and Desktop & Dock. */

import { APPEARANCE_ROWS } from "../appearance.ts";
import { DESKTOP_ROWS } from "./desktop.ts";
import { DISPLAY_ROWS } from "./displays.ts";
import { WALLPAPER_ROWS } from "./wallpaper.ts";

export const LOOK_ROWS = [...APPEARANCE_ROWS, ...WALLPAPER_ROWS, ...DISPLAY_ROWS, ...DESKTOP_ROWS] as const;
