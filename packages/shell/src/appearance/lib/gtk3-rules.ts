/**
 * GTK 3's window buttons as Dashi's shapes (M4, D1192), and Chromium's
 * (Helium's) where it draws its title buttons from the GTK theme: the rules of
 * Dashi's block in `~/.config/gtk-3.0/gtk.css` (gtk-css.ts), for the mode in
 * force, since GTK 3 has no media queries.
 */

import type { WindowLights } from "@dashi/ui";
import { CONTROLS, type Control, colorOf, SHAPES } from "./gtk-shapes.ts";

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

/**
 * The rules for GTK 3 apps and for Chromium-based browsers (Helium) on their
 * GTK theme, which draw their title buttons from GTK 3 style contexts under
 * a `headerbar` node too (Chromium's `ui/gtk/nav_button_provider_gtk.cc`).
 * GTK 3 can neither transform nor size a background (a `background-size`
 * on a gradient is ignored: it fills the button), so each button's box is
 * the shape itself: its 16 px icon gets a margin that takes it out of the
 * size, `min-width`/`min-height` give the shape's size, the radius rounds
 * it, and the glyph is transparent. A 1 px border, clear until hovered, is
 * the hover's growth. Spacing: the theme puts 6 px between buttons and the
 * headerbar has 6 px of padding; the margins below land the centers 20 px
 * apart from 20 px in, as comp spaces its own. GTK 3 marks every widget of
 * an unfocused window (and Chromium its buttons) `:backdrop`.
 */
export function gtk3Rules(lights: WindowLights): string {
  const lead = CONTROL_FIRST_CENTER - SHAPES.close.width / 2 - HEADERBAR_PADDING - HOVER_BORDER;
  // The visible gap is border + margin-right + spacing + border.
  const trailing = CONTROL_GAP - BUTTON_SPACING - 2 * HOVER_BORDER;
  const shape = (control: Control) => {
    const { width, height, radius } = SHAPES[control];
    const selector = `headerbar button.titlebutton.${control}`;
    const color = colorOf(lights, control);
    // Each state names its image and color: themes style titlebuttons per state. Asleep in ink, lit when reached.
    return `${selector} { min-width: ${width}px; min-height: ${height}px; border-radius: ${radius + HOVER_BORDER}px; background-image: none; background-color: ${lights.rest}; }
${selector}:hover { background-image: none; background-color: ${color}; border-color: ${color}; }
${selector}:active { background-image: none; background-color: ${color}; border-color: ${color}; }
${selector}:backdrop { background-image: none; background-color: ${lights.inactive}; border-color: transparent; }
${selector}:backdrop:hover { background-image: none; background-color: ${color}; border-color: ${color}; }`;
  };
  return `headerbar button.titlebutton {
  min-width: 0;
  min-height: 0;
  padding: 0;
  margin: 0 ${trailing}px 0 0;
  border: ${HOVER_BORDER}px solid transparent;
  background-clip: padding-box;
  background-image: none;
  color: transparent;
  box-shadow: none;
  text-shadow: none;
  -gtk-icon-shadow: none;
}
headerbar button.titlebutton image { margin: -${TITLE_ICON}px; opacity: 0; }
headerbar button.titlebutton.close { margin-left: ${lead}px; }
${CONTROLS.map(shape).join("\n")}`;
}
