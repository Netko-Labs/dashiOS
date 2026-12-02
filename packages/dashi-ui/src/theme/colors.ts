/**
 * The colours the palette was missing (docs/design.html CO-5): names for what
 * modules wrote as hex. No hex outside theme/ (H21): "no fill" is CLEAR,
 * words on a fill are onAccent, onPrimary or onAgent, never a loose white,
 * and each fixed set a module used to keep lives here, on Ristretto (CO-1),
 * checked by contrast.test.ts.
 */

import { darkColors, lightColors, type Palette, TRUE_BLACK } from "./palette.ts";
import { RISTRETTO_GLASS, RISTRETTO_NEUTRALS } from "./ristretto.ts";
import { ON_COLOUR } from "./tones.ts";

/** No fill: a view that paints nothing. */
export const CLEAR = "#00000000";
/**
 * A fill nobody sees that still takes the pointer: Metal hands the pointer
 * only to what paints, so a hit area paints one step above nothing.
 */
export const HIT_AREA = "#00000001";

/** A switch's and a slider's knob: white in both modes, lifted by its shadow. */
export const KNOB = ON_COLOUR;
/** Words on red's fill (a destructive button): white, AA on every step of it (CO-7). */
export const ON_DANGER = ON_COLOUR;

/**
 * What a sheet's scrim lays over the window: black, deeper in Dark, where the
 * ground is near black or black and a light wash would show nothing.
 */
export const SCRIM = { light: "#00000026", dark: "#0000008c" } as const;

/** Words and glyphs on the agents' mauve (the consent tile, the capsule, a badge): white (CO-3, CO-14). */
export const ON_AGENT = ON_COLOUR;

/** "On" in a mode: the accent's `selection` under `onAccent` (CO-2); every switch, tick, chosen pill and lit tile, in both kits. */
export interface OnColors {
  on: string;
  onInk: string;
}

/** The one "on" of a palette (useColors() carries the person's accent into it). */
export const onOf = (colors: Palette): OnColors => ({ on: colors.selection, onInk: colors.onAccent });

/** The screenshot area (SH-33, GL-6): black at 35 % outside it, clear inside, a light edge, its words on dark chips; never glass. */
export const CAPTURE_AREA = { outside: "#00000059", edge: "#ffffffd9", labelGround: "#000000a6", labelInk: "#ffffff" } as const;

/**
 * The login screen's and the lock's words and controls over the wallpaper:
 * its ground (the wallpaper darkened, or lightened), Ristretto's text and 70%
 * of it, the field (its edge the focus ring while it has the keyboard, KB-2),
 * the power buttons and one held, the initials' disc, the session chip, a
 * wrong password's words (the mode's error ink) and the ring.
 */
export interface LoginColors {
  ground: string;
  ink: string;
  muted: string;
  field: string;
  button: string;
  buttonHeld: string;
  initialsGround: string;
  chip: string;
  wrong: string;
  focusRing: string;
  /** A glyph on an ink fill (the field's go arrow). */
  onInk: string;
}

/** The login screen (always: nobody has signed in to choose) and the lock in Dark: the wallpaper darkened to 72% black. */
export const LOGIN: LoginColors = {
  ground: `${TRUE_BLACK.ground}b8`,
  ink: TRUE_BLACK.ink,
  muted: `${TRUE_BLACK.ink}b3`,
  field: "#ffffff26",
  button: "#ffffff26",
  buttonHeld: "#ffffff59",
  initialsGround: "#ffffff2e",
  chip: "#ffffff1a",
  wrong: darkColors.error,
  focusRing: darkColors.focusRing,
  onInk: darkColors.onPrimary,
};

/** Ristretto's text by day: the lock's words in Light. */
const DAY_TEXT = RISTRETTO_NEUTRALS.light.text;

/**
 * The lock in Light: the wallpaper lightened to 82% paper under Ristretto's
 * text, so its words read on any wallpaper as Dark's do; its washes are the
 * text's.
 */
export const LOGIN_LIGHT: LoginColors = {
  ground: `${RISTRETTO_GLASS.paper.light}d0`,
  ink: DAY_TEXT,
  muted: `${DAY_TEXT}b3`,
  field: `${DAY_TEXT}1a`,
  button: `${DAY_TEXT}1a`,
  buttonHeld: `${DAY_TEXT}40`,
  initialsGround: `${DAY_TEXT}24`,
  chip: `${DAY_TEXT}14`,
  wrong: lightColors.error,
  focusRing: lightColors.focusRing,
  onInk: lightColors.onPrimary,
};

/** The set for a mode: the login screen asks for "dark" always, the lock for the person's mode. */
export const loginColors = (mode: "light" | "dark"): LoginColors => (mode === "light" ? LOGIN_LIGHT : LOGIN);

/** Behind a picture shown full size (the Store's lightbox). */
export const MEDIA_SCRIM = "#000000cc";

/** The tile behind a terminal tool's icon (the Store): smoke, an icon's tile by night, in both modes (IC-1). */
export const INK_TILE = RISTRETTO_GLASS.smoke;
