/**
 * GTK 3's window buttons as Dashi's shapes (M4, D1192, D1282), and Chromium's
 * (Helium's) where it draws its title buttons from the GTK theme: the rules of
 * Dashi's block in `~/.config/gtk-3.0/gtk.css` (gtk-css.ts), for the mode in
 * force, since GTK 3 has no media queries. What CSS can't draw (the pebble,
 * the glyphs) are small SVGs beside it, in `dashi/`: GTK 3 reads no `data:`
 * URL, and resolves a relative one against the file that names it.
 */

import { WINDOW_LIGHTS } from "@dashi/ui";
import { CONTROLS, type Control, colorOf, glyphSvg, PEBBLE, pebbleParts, SHAPES } from "./gtk-shapes.ts";

type Mode = "light" | "dark";

/** The folder beside GTK 3's gtk.css that holds the pictures its rules name. */
export const PICTURES = "dashi";

/** The icon GTK 3 and Chromium size a title button around; the image's margin takes all of it out. */
const TITLE_ICON = 16;
/** comp's first control center and the gap between two controls' edges (centers 20 px apart). */
const CONTROL_FIRST_CENTER = 20;
const CONTROL_GAP = 7;
/** The headerbar's left padding in GTK 3 themes (Adwaita, adw-gtk3) and Chromium's frame. */
const HEADERBAR_PADDING = 6;
/** The spacing GTK 3's headerbar and Chromium put between title buttons. */
const BUTTON_SPACING = 6;
/** The clear border each button carries; hovered, it takes the color, so the shape grows a pixel each way. */
const HOVER_BORDER = 1;

/** The pebble's cap: its right end, half its height wide, in the box's right padding. */
const CAP = PEBBLE.height / 2;
/** How far the last button reaches into the box's end, so its shape's centre sits 12 from the pebble's end (comp's 72 for zoom at 60). */
const LAST_REACH = 4;

type Part = "body" | "cap";
const pebbleFile = (mode: Mode, part: Part, behind: boolean): string => `pebble-${mode}-${part}${behind ? "-behind" : ""}.svg`;
const glyphFile = (control: Control, mode: Mode): string => `${control}-${mode}.svg`;
const picture = (file: string): string => `url("${PICTURES}/${file}")`;

/** Every picture GTK 3's rules name, both modes', by file name: written once beside gtk.css (gtk-css.ts). */
export function gtk3Pictures(): Readonly<Record<string, string>> {
  const pictures: Record<string, string> = {};
  for (const mode of ["light", "dark"] as const) {
    const lights = WINDOW_LIGHTS[mode];
    for (const behind of [false, true]) {
      const parts = pebbleParts(lights.pebble, lights.edge, behind);
      for (const part of ["body", "cap"] as const) pictures[pebbleFile(mode, part, behind)] = parts[part];
    }
    for (const control of CONTROLS) {
      const glyph = glyphSvg(control, lights.glyph);
      if (glyph !== null) pictures[glyphFile(control, mode)] = glyph;
    }
  }
  return pictures;
}

/**
 * The pebble. GTK 3's header bar holds its title buttons in a box of their
 * own, `box.left` (gtkheaderbar.c), as tall as the bar. The pebble is two
 * pictures centred in it, 22 tall whatever the bar's height: its body from
 * 8 px in, cut where the buttons end (the box's content), and its cap in the
 * box's right padding; the last button reaches into that end so its shape's
 * centre is 12 from the pebble's end. Three buttons make comp's pebble, 8 to
 * 72; a dialog's lone close one around it. Half there behind a window not in
 * front. GTK packs a separator after the buttons, shown when the bar has more
 * at its start (gedit's Open): it is drawn as nothing, but the box still puts
 * its spacing before it and GTK 3 never sizes a widget below zero, so zoom,
 * the button before it, takes that spacing back.
 */
function pebbleRules(mode: Mode, trailing: number): string {
  const box = "headerbar > box.left";
  const pictures = (behind: boolean) => `${picture(pebbleFile(mode, "body", behind))}, ${picture(pebbleFile(mode, "cap", behind))}`;
  return `${box} {
  padding-right: ${CAP}px;
  background-image: ${pictures(false)};
  background-size: ${PEBBLE.body}px ${PEBBLE.height}px, ${CAP}px ${PEBBLE.height}px;
  background-position: ${PEBBLE.left - HEADERBAR_PADDING}px center, right center;
  background-repeat: no-repeat;
  background-origin: padding-box;
  background-clip: content-box, padding-box;
}
${box}:backdrop { background-image: ${pictures(true)}; }
${box} > separator.titlebutton { min-width: 0; margin: 0; padding: 0; border: none; background: none; }
${box} > button.titlebutton:last-child { margin-right: ${trailing - LAST_REACH}px; }
${box} > button.titlebutton.maximize:not(:last-child) { margin-right: ${trailing - LAST_REACH - BUTTON_SPACING}px; }`;
}

/** A shape asleep in ink, faint behind a window not in front, and reached: lit in its colour under its glyph. */
function shapeRules(control: Control, mode: Mode): string {
  const lights = WINDOW_LIGHTS[mode];
  const { width, height, radius } = SHAPES[control];
  const selector = `headerbar button.titlebutton.${control}`;
  const color = colorOf(lights, control);
  const glyph = glyphSvg(control, lights.glyph) === null ? "none" : picture(glyphFile(control, mode));
  const lit = `background-image: ${glyph}; background-color: ${color}; border-color: ${color};`;
  // Each state names its image and color: themes style titlebuttons per state.
  return `${selector} { min-width: ${width}px; min-height: ${height}px; border-radius: ${radius + HOVER_BORDER}px; background-image: none; background-color: ${lights.rest}; }
${selector}:hover { ${lit} }
${selector}:active { ${lit} }
${selector}:backdrop { background-image: none; background-color: ${lights.inactive}; border-color: transparent; }
${selector}:backdrop:hover { ${lit} }`;
}

/**
 * The rules for GTK 3 apps and for Chromium-based browsers (Helium) on their
 * GTK theme, which draw their title buttons from GTK 3 style contexts under
 * a `headerbar` node too (Chromium's `ui/gtk/nav_button_provider_gtk.cc`;
 * it has no `box.left`, so no pebble). GTK 3 can neither transform nor size
 * a background gradient, so each button's box is the shape itself: its 16 px
 * icon gets a margin that takes it out of the size, `min-width`/`min-height`
 * give the shape's size, the radius rounds it, and the icon is transparent.
 * A 1 px border, clear until hovered, is the hover's growth; the glyph is a
 * picture over the border box, so it grows with it. Spacing: the theme puts
 * 6 px between buttons and the headerbar has 6 px of padding; the margins
 * below land the centers 20 px apart from 20 px in, as comp spaces its own.
 * GTK 3 marks every widget of an unfocused window (and Chromium its buttons)
 * `:backdrop`.
 */
export function gtk3Rules(mode: Mode): string {
  const lead = CONTROL_FIRST_CENTER - SHAPES.close.width / 2 - HEADERBAR_PADDING - HOVER_BORDER;
  // The visible gap is border + margin-right + spacing + border.
  const trailing = CONTROL_GAP - BUTTON_SPACING - 2 * HOVER_BORDER;
  return `${pebbleRules(mode, trailing)}
headerbar button.titlebutton {
  min-width: 0;
  min-height: 0;
  padding: 0;
  margin: 0 ${trailing}px 0 0;
  border: ${HOVER_BORDER}px solid transparent;
  background-clip: padding-box;
  background-origin: border-box;
  background-size: 100% 100%;
  background-repeat: no-repeat;
  background-image: none;
  color: transparent;
  box-shadow: none;
  text-shadow: none;
  -gtk-icon-shadow: none;
}
headerbar button.titlebutton image { margin: -${TITLE_ICON}px; opacity: 0; }
headerbar button.titlebutton.close { margin-left: ${lead}px; }
${CONTROLS.map((control) => shapeRules(control, mode)).join("\n")}`;
}
