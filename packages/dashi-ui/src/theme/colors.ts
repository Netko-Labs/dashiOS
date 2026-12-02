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
 * The lock's and the login screen's words and controls (LK-4, LK-11; decisions.md D983): words in the text
 * colour by day and white by night, never coloured; the line in sub; the field a wash of white (`GLASS.fill`)
 * with the glass edge, its ring lavender while it has the keyboard and red's ink when the password was
 * wrong; the go button a disc of the words' colour under white by day and black by night; a bead's and a
 * held button's washes; `ground`, the sheet where no glass is drawn (the login screen's compositor draws
 * none): the wallpaper under milk or black.
 */
export interface LoginColors {
  ground: string;
  ink: string;
  muted: string;
  field: string;
  edge: string;
  button: string;
  buttonHeld: string;
  initialsGround: string;
  chip: string;
  wrong: string;
  focusRing: string;
  /** A glyph on an ink fill (the field's go arrow). */
  onInk: string;
}

const NIGHT = RISTRETTO_NEUTRALS.dark;
const DAY = RISTRETTO_NEUTRALS.light;

/** The login screen (always: nobody has signed in to choose a mode) and the lock by night. */
export const LOGIN: LoginColors = {
  ground: `${TRUE_BLACK.ground}99`,
  ink: ON_COLOUR,
  muted: NIGHT.sub,
  field: `${ON_COLOUR}1A`,
  edge: `${ON_COLOUR}70`,
  button: `${ON_COLOUR}1A`,
  buttonHeld: `${ON_COLOUR}38`,
  initialsGround: `${ON_COLOUR}2E`,
  chip: `${ON_COLOUR}1A`,
  wrong: darkColors.error,
  focusRing: darkColors.focusRing,
  onInk: TRUE_BLACK.ground,
};

/** The lock by day: Ristretto's text over milk. */
export const LOGIN_LIGHT: LoginColors = {
  ground: `${RISTRETTO_GLASS.paper.light}D9`,
  ink: DAY.text,
  muted: DAY.sub,
  field: `${ON_COLOUR}8C`,
  edge: `${DAY.text}9E`,
  button: `${DAY.text}1A`,
  buttonHeld: `${DAY.text}40`,
  initialsGround: `${DAY.text}24`,
  chip: `${DAY.text}14`,
  wrong: lightColors.error,
  focusRing: lightColors.focusRing,
  onInk: ON_COLOUR,
};

/**
 * The lock's glass clock round its colour (LK-2, decisions.md D987): a white rim along its top edges (lit from
 * above: strong by day, a breath by night), a hairline of the text round it by day, and its solid face under
 * Reduce Transparency (LK-12: milk, or black on a light wallpaper). A person's photo is dimmed a fifth by night
 * under the lock (`dim`, LK-1); Dashi's own wallpapers draw their own Dark.
 */
export const LOCK_CLOCK = {
  rim: { light: `${ON_COLOUR}E6`, dark: `${ON_COLOUR}38` },
  hairline: `${DAY.text}29`,
  solid: { milk: RISTRETTO_GLASS.milk, black: TRUE_BLACK.ground },
  dim: `${TRUE_BLACK.ground}33`,
  clear: CLEAR,
} as const;

/** The set for a mode: the login screen asks for "dark" always, the lock for the person's mode. */
export const loginColors = (mode: "light" | "dark"): LoginColors => (mode === "light" ? LOGIN_LIGHT : LOGIN);

/** Behind a picture shown full size (the Store's lightbox). */
export const MEDIA_SCRIM = "#000000cc";

/** The tile behind a terminal tool's icon (the Store): smoke, an icon's tile by night, in both modes (IC-1). */
export const INK_TILE = RISTRETTO_GLASS.smoke;
