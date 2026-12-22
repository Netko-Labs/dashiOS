/**
 * Dashi's colors as GTK knows them. libadwaita (and adw-gtk3, which copies its
 * names) paints every surface from a handful of named colors: window, view,
 * headerbar, sidebar, card, popover, dialog, and the accent, destructive,
 * warning, success, and error pairs. Setting those in the person's gtk.css
 * re-colors every GNOME app at once, so Files or Text Editor beside a
 * Dashi-decorated window read as one desktop (D858): the headerbar is the very
 * colour comp's render/titlebar.rs paints a title bar (Ristretto's card when
 * active, the window's ground when not: D840), the accent is the person's (one
 * of Ristretto's ten, its fill in each mode under white; mauve by default), and
 * destructive is red (@dashios/ui theme/gtk.ts).
 *
 * Two spellings, because versions differ: `@define-color window_bg_color`
 * (every libadwaita, and GTK 3) and the custom property `--window-bg-color`
 * (libadwaita 1.6+, which maps one to the other at `:root`, so either works
 * there; both are written so a version that reads only one still follows).
 */

import { type AccentName, accentTokens, DEFAULT_ACCENT, GNOME_ACCENT, GTK_DARK, GTK_LIGHT, type GtkNamedColors, ON_COLOUR } from "@dashios/ui";
import { CORNER_RADIUS, DEFAULT_CORNERS } from "./corners.ts";

/** What the block depends on: Dark Mode, the Appearance setting's window corners, and the accent. */
export interface GtkStyle {
  dark: boolean;
  /** Logical pixels; the compositor rounds every window to the same radius (IPC `chrome {radius}`). */
  radius: number;
  /** The accent (appearance/accent.ts); null is the default, mauve. */
  accent: AccentName | null;
}

export const DEFAULT_STYLE: GtkStyle = { dark: false, radius: CORNER_RADIUS[DEFAULT_CORNERS], accent: null };

type NamedColors = GtkNamedColors;

/** The accent's fill as Light draws it, the one colour toolkits that take a single accent get; mauve with none. */
export const accentFill = (accent: AccentName | null): string => accentTokens(accent ?? DEFAULT_ACCENT, false).selection;

/** The libadwaita accent the portal's and gsettings' `accent-color` names for the accent (@dashios/ui GNOME_ACCENT, D858). */
export const gnomeAccent = (accent: AccentName | null): string => GNOME_ACCENT[accent ?? DEFAULT_ACCENT];

/** The named colours in a mode, with the accent's fill under white words (CO-14). */
export function gtkColors(dark: boolean, accent: AccentName | null = null): NamedColors {
  return { ...(dark ? GTK_DARK : GTK_LIGHT), accent_bg_color: accentTokens(accent ?? DEFAULT_ACCENT, dark).selection, accent_fg_color: ON_COLOUR };
}

/**
 * The names GTK 3's own Adwaita (and Chromium, which paints from the GTK theme)
 * still read when adw-gtk3 is not installed. adw-gtk3 defines the same names
 * from the libadwaita ones, so saying it again changes nothing there.
 */
function legacyColors(colors: NamedColors): Readonly<Record<string, string>> {
  return {
    theme_bg_color: colors.window_bg_color,
    theme_fg_color: colors.window_fg_color,
    theme_base_color: colors.view_bg_color,
    theme_text_color: colors.view_fg_color,
    theme_selected_bg_color: colors.accent_bg_color,
    theme_selected_fg_color: colors.accent_fg_color,
    theme_unfocused_selected_bg_color: colors.accent_bg_color,
    theme_unfocused_selected_fg_color: colors.accent_fg_color,
  };
}

const defineColors = (colors: NamedColors, indent = ""): string =>
  Object.entries({ ...colors, ...legacyColors(colors) })
    .map(([name, value]) => `${indent}@define-color ${name} ${value};`)
    .join("\n");

const customProperties = (colors: NamedColors, indent: string): string =>
  Object.entries(colors)
    .map(([name, value]) => `${indent}--${name.replaceAll("_", "-")}: ${value};`)
    .join("\n");

/**
 * libadwaita draws most apps' top bar "flat": no color of its own, so the
 * window's background shows through and a headerbar reads as part of the
 * page. Next to Dashi's tinted title bars that looks like a different desktop,
 * so a flat top bar takes the headerbar color too (raised ones already do).
 * The backdrop rule keeps the unfocused tint comp paints.
 */
const FLAT_TOP_BARS = `toolbarview > .top-bar:not(.raised) { background-color: var(--headerbar-bg-color); color: var(--headerbar-fg-color); }
toolbarview > .top-bar:not(.raised):backdrop { background-color: var(--headerbar-backdrop-color); }`;

/**
 * GTK 4 / libadwaita: both modes in one file. libadwaita 1.9 itself switches
 * with `@media (prefers-color-scheme: dark)`, which GTK 4.16+ answers from the
 * portal's color-scheme, so a running app follows Dark Mode without Dashi
 * rewriting anything. `--window-radius` is the corner libadwaita draws on a
 * window it decorates itself; it is the compositor's radius so the two agree.
 */
export function gtk4Colors(radius: number, accent: AccentName | null = null): string {
  const light = gtkColors(false, accent);
  const dark = gtkColors(true, accent);
  return `${defineColors(light)}
@media (prefers-color-scheme: dark) {
${defineColors(dark, "  ")}
}
:root {
${customProperties(light, "  ")}
  --window-radius: ${radius}px;
}
@media (prefers-color-scheme: dark) {
  :root {
${customProperties(dark, "    ")}
  }
}
${FLAT_TOP_BARS}`;
}

/**
 * GTK 3: no media queries, so the mode in force. `adw-gtk3` and
 * `adw-gtk3-dark` are the theme (apps.ts); these names recolor either.
 */
export function gtk3Colors(dark: boolean, accent: AccentName | null = null): string {
  return defineColors(gtkColors(dark, accent));
}
