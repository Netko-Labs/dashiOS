/**
 * Dashi's colours as GTK knows them (libadwaita's named colours, which adw-gtk3 copies), on Ristretto (D858): the
 * grounds the compositor's title bars paint (D840: the card when active, the window's ground when not), the
 * status pairs (white on each colour's fill, by night its deep tone: CO-14), the window's three shapes, and the
 * libadwaita accent each of the ten is nearest, for the portal. The shell writes them into the person's gtk.css
 * (shell/src/shared/appearance/gtk-colors.ts), with the person's accent drawn in.
 */

import type { AccentName } from "./accent/index.ts";
import { GLASS } from "./glass.ts";
import { RISTRETTO_MODES, RISTRETTO_NEUTRALS } from "./ristretto.ts";
import { ON_COLOUR, toneOf } from "./tones.ts";

/** The libadwaita named colors Dashi sets; the custom property is the same name with dashes. */
type GtkSurface = "window" | "view" | "headerbar" | "sidebar" | "secondary_sidebar" | "card" | "dialog" | "popover" | "thumbnail";
type GtkStatus = "accent" | "destructive" | "warning" | "success" | "error";
type GtkColorName =
  | `${GtkStatus}_${"bg" | "fg"}_color`
  | `${GtkSurface}_${"bg" | "fg"}_color`
  | `${"headerbar" | "sidebar" | "secondary_sidebar"}_backdrop_color`;
export type GtkNamedColors = Readonly<Record<GtkColorName, string>>;
export type GtkStatusColors = Pick<GtkNamedColors, `${GtkStatus}_${"bg" | "fg"}_color`>;

/**
 * The window's three shapes in one mode (M4, D1192): asleep in `rest` inside a `pebble` with an `edge`; the one
 * reached lit in its colour (error, warning, success: red, peach, green) under its `glyph`; and faint for a window
 * without focus (D840).
 */
export interface WindowLights {
  close: string;
  minimize: string;
  zoom: string;
  rest: string;
  pebble: string;
  edge: string;
  glyph: string;
  inactive: string;
}

/** The window's shapes as the compositor paints them (titlebar.rs), for GTK's own title bars (gtk-css.ts). */
export const WINDOW_LIGHTS: Readonly<Record<"light" | "dark", WindowLights>> = {
  light: { ...RISTRETTO_MODES.light.windowShapes, inactive: RISTRETTO_NEUTRALS.light.faint },
  dark: { ...RISTRETTO_MODES.dark.windowShapes, inactive: RISTRETTO_NEUTRALS.dark.faint },
};

/**
 * The status pairs in a mode: white words on each colour's fill (its Light tone where white holds 4.5:1, else
 * its deep tone; by night its deep tone). libadwaita derives its own text variants from the fills. The accent's
 * pair is the default's; gtk-colors.ts draws the person's in.
 */
function status(dark: boolean): GtkStatusColors {
  const fill = (name: "mauve" | "red" | "peach" | "green"): string => toneOf(name, dark).fill;
  return {
    accent_bg_color: fill("mauve"),
    accent_fg_color: ON_COLOUR,
    destructive_bg_color: fill("red"),
    destructive_fg_color: ON_COLOUR,
    warning_bg_color: fill("peach"),
    warning_fg_color: ON_COLOUR,
    success_bg_color: fill("green"),
    success_fg_color: ON_COLOUR,
    error_bg_color: fill("red"),
    error_fg_color: ON_COLOUR,
  };
}

const DAY = RISTRETTO_NEUTRALS.light;
const NIGHT = RISTRETTO_NEUTRALS.dark;

/** By day: the window's cool grey, white views and cards, the title bar the card's white when active and the window's grey when not. */
export const GTK_LIGHT: GtkNamedColors = {
  ...status(false),
  window_bg_color: DAY.window,
  window_fg_color: DAY.text,
  view_bg_color: DAY.card,
  view_fg_color: DAY.text,
  headerbar_bg_color: DAY.card,
  headerbar_fg_color: DAY.text,
  headerbar_backdrop_color: DAY.window,
  sidebar_bg_color: GLASS.levels.thick.light.solid,
  sidebar_fg_color: DAY.text,
  sidebar_backdrop_color: DAY.window,
  secondary_sidebar_bg_color: DAY.window,
  secondary_sidebar_fg_color: DAY.text,
  secondary_sidebar_backdrop_color: DAY.window,
  card_bg_color: DAY.card,
  card_fg_color: DAY.text,
  dialog_bg_color: DAY.window,
  dialog_fg_color: DAY.text,
  popover_bg_color: DAY.card,
  popover_fg_color: DAY.text,
  thumbnail_bg_color: DAY.card,
  thumbnail_fg_color: DAY.text,
};

/**
 * True black: the window and the view are the black ground, a headerbar Ristretto's card (#0E0E13) as the
 * compositor paints a focused title bar and the black ground when unfocused; sidebars and cards the card, popovers
 * the raised step; the words Ristretto's text.
 */
export const GTK_DARK: GtkNamedColors = {
  ...status(true),
  window_bg_color: NIGHT.window,
  window_fg_color: NIGHT.text,
  view_bg_color: NIGHT.window,
  view_fg_color: NIGHT.text,
  headerbar_bg_color: NIGHT.card,
  headerbar_fg_color: NIGHT.text,
  headerbar_backdrop_color: NIGHT.window,
  sidebar_bg_color: NIGHT.card,
  sidebar_fg_color: NIGHT.text,
  sidebar_backdrop_color: NIGHT.window,
  secondary_sidebar_bg_color: NIGHT.card,
  secondary_sidebar_fg_color: NIGHT.text,
  secondary_sidebar_backdrop_color: NIGHT.window,
  card_bg_color: NIGHT.card,
  card_fg_color: NIGHT.text,
  dialog_bg_color: NIGHT.card,
  dialog_fg_color: NIGHT.text,
  popover_bg_color: NIGHT.raised,
  popover_fg_color: NIGHT.text,
  thumbnail_bg_color: NIGHT.raised,
  thumbnail_fg_color: NIGHT.text,
};

/**
 * The libadwaita accent the portal's `accent-color` names for each of the ten (D858), the nearest of GNOME's
 * nine in OKLab (worked out once; names only, so no other platform's colour is written here: CO-4).
 */
export const GNOME_ACCENT: Readonly<Record<AccentName, string>> = {
  mauve: "purple",
  pink: "pink",
  red: "red",
  peach: "orange",
  yellow: "yellow",
  green: "green",
  teal: "teal",
  sapphire: "teal",
  blue: "blue",
  lavender: "blue",
};
