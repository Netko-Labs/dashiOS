/**
 * What settings.ts reads the file into: the `Settings` the shell works from,
 * and the defaults every key falls back to (settings.ts documents the file).
 */

import { type AccentName, DEFAULT_TEXT_SIZE } from "@dashios/ui";
import { DOCK_DEFAULTS, type DockSettings } from "../dock/settings.ts";
import { DEFAULT_INPUT_METHOD, type InputMethodName } from "../input-method.ts";
import { type CornerName, DEFAULT_CORNERS, DEFAULT_POINTER_SIZE } from "../shared/appearance/index.ts";
import type { SpaceNames } from "../spaces/types.ts";
import { DEFAULT_WALLPAPER_MODE, type WallpaperChoice } from "../wallpaper/catalog.ts";
import { DEFAULT_X11_SCALING, type X11Scaling } from "../xwayland-scale.ts";
import type { KeyboardSettings, MouseSettings, TouchpadSettings } from "./settings-schema.ts";

export interface Settings {
  input: { touchpad: TouchpadSettings; mouse: MouseSettings };
  keyboard: KeyboardSettings;
  idle: { blankAfterSeconds: number; sleepAfterSeconds: number };
  /** The status area (settings-app/store.ts `MenuBarSettings`); every key has a value. */
  menuBar: { batteryPercent: boolean; sound: boolean };
  /** The input method the session runs (input-method.ts). */
  inputMethod: { engine: InputMethodName };
  appearance: {
    cornerRadius: CornerName;
    reduceMotion: boolean;
    /** Settings › Accessibility › Blink the caret: every Metal field's caret blinks (Phase, D1530); off, steady. */
    blinkCaret: boolean;
    /** Every glass material is its solid twin (glass-style.ts, GL-3). */
    reduceTransparency: boolean;
    /** Glass, cards and Control Center's tiles keep a 3:1 edge (glass-style.ts, appearance/contrast.ts, D1162). */
    increaseContrast: boolean;
    /** Every switch shows a mark (a bar when on, a ring when off) and a tile's knob that is on a tick (Settings › Accessibility, D1164, D1251). */
    wordsAndShapes: boolean;
    /** Apps that aren't Dashi's get glass where they ask (glass-style.ts, D731). */
    glassForApps: boolean;
    /** Other apps' icons on Dashi's milk ("glass", following Dashi's list and the measure) or as they are (IC-8). */
    otherIcons: "glass" | "as-is";
    /** The person's choice for one app, by its icon's name, over the choice for all (IC-8). */
    otherIconsApps: Record<string, "glass" | "as-is">;
    /** The wallpaper's colour comes through glass by its saturation; off, saturation 1 (GL-4). */
    tintGlass: boolean;
    /** Battery saver keeps glass, the wallpaper only behind it (GL-3, D729); off, glass stays as it is. */
    lighterGlassOnSaver: boolean;
    highlightActiveWindow: boolean;
    pointerSize: number;
    /** What the shell's type is multiplied by (text-size.ts). */
    textSize: number;
    x11Apps: X11Scaling;
    wallpaper: WallpaperChoice;
    /** The person's accent, one of Ristretto's ten (appearance/accent.ts, CO-10); none is mauve. */
    accent?: AccentName | undefined;
  };
  /** The Dock (dock/settings.ts); every key has a value. */
  dock: DockSettings;
  /** Spaces (spaces/): no count leaves them as they are. */
  spaces: { count?: number; names?: SpaceNames; switchOnActivate: boolean; fullscreenDesktop: boolean; perScreen: boolean };
}

export interface Loaded {
  settings: Settings;
  /** What was wrong, for the log; the settings already ignore it. */
  problems: string[];
}

export const DEFAULT_BLANK_AFTER = 300;

export function defaults(): Settings {
  return {
    input: { touchpad: {}, mouse: {} },
    keyboard: {},
    idle: { blankAfterSeconds: DEFAULT_BLANK_AFTER, sleepAfterSeconds: 0 },
    menuBar: { batteryPercent: false, sound: true },
    inputMethod: { engine: DEFAULT_INPUT_METHOD },
    appearance: {
      cornerRadius: DEFAULT_CORNERS,
      reduceMotion: false,
      blinkCaret: true,
      reduceTransparency: false,
      increaseContrast: false,
      wordsAndShapes: false,
      glassForApps: true,
      otherIcons: "glass",
      otherIconsApps: {},
      tintGlass: true,
      lighterGlassOnSaver: true,
      highlightActiveWindow: false,
      pointerSize: DEFAULT_POINTER_SIZE,
      textSize: DEFAULT_TEXT_SIZE,
      x11Apps: DEFAULT_X11_SCALING,
      wallpaper: { mode: DEFAULT_WALLPAPER_MODE },
    },
    dock: { ...DOCK_DEFAULTS },
    spaces: { switchOnActivate: true, fullscreenDesktop: true, perScreen: true },
  };
}
