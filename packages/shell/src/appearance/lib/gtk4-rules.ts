/**
 * GTK 4's and libadwaita's window buttons as Dashi's shapes (M4, D1192): the
 * rules of Dashi's block in `~/.config/gtk-4.0/gtk.css` (gtk-css.ts). Both
 * modes are in the file; GTK 4 answers the dark media query from the portal.
 */

import { WINDOW_LIGHTS, type WindowLights } from "@dashi/ui";
import { CONTROLS, type Control, colorOf, HOVER_SCALE, SHAPES } from "./gtk-shapes.ts";

/** comp's CONTROL_SPACING: centers 20 px apart. Each button is a 14 px slot plus padding. */
const SLOT = 14;
const REACH = 3;
/** The pebble the shapes sleep in (comp's paint.rs `PEBBLE`, 22 tall): a pill, a little room at its ends. */
const PEBBLE_RADIUS = 11;
const PEBBLE_PADDING = 4;

/** GTK 4's colour rules for one mode's shapes: asleep in ink inside the pebble, faint in a window without focus, the one reached lit in its colour. */
function gtk4ShapeColors(lights: WindowLights): string {
  return [
    `windowcontrols { background-color: ${lights.pebble}; box-shadow: inset 0 0 0 1px ${lights.edge}; }`,
    `windowcontrols > button > image { background-color: ${lights.rest}; }`,
    `window:backdrop windowcontrols > button > image { background-color: ${lights.inactive}; }`,
    ...CONTROLS.map((control) => `windowcontrols > button.${control}:hover > image { background-color: ${colorOf(lights, control)}; }`),
  ].join("\n");
}

/**
 * The block's rules for libadwaita and GTK 4. The button's image is the
 * shape: sized and rounded per control, its icon hidden (Dashi's controls
 * carry no glyph; the shape is the meaning); its colours Light's, and Dark's
 * under the dark media query, as the named colours are.
 */
export function gtk4Rules(): string {
  const shape = (control: Control) => {
    const { width, height, radius } = SHAPES[control];
    return `windowcontrols > button.${control} > image {
  min-width: ${width}px;
  min-height: ${height}px;
  -gtk-icon-size: ${Math.min(width, height)}px;
  border-radius: ${radius}px;
}`;
  };
  return `windowcontrols { border-spacing: 0; border-radius: ${PEBBLE_RADIUS}px; padding: 0 ${PEBBLE_PADDING}px; }
windowcontrols.start { margin-left: 3px; }
windowcontrols.end { margin-right: 3px; }
windowcontrols > button {
  min-width: ${SLOT}px;
  min-height: ${SLOT}px;
  padding: ${REACH}px;
  margin: 0;
  background: none;
  box-shadow: none;
}
windowcontrols > button > image {
  padding: 0;
  margin: 0;
  color: transparent;
  box-shadow: none;
  transition: background-color 120ms ease-out, transform 120ms ease-out;
}
${CONTROLS.map(shape).join("\n")}
windowcontrols > button:hover > image { transform: scale(${HOVER_SCALE}); }
windowcontrols > button:active > image { filter: brightness(0.9); }
${gtk4ShapeColors(WINDOW_LIGHTS.light)}
@media (prefers-color-scheme: dark) {
${gtk4ShapeColors(WINDOW_LIGHTS.dark).replaceAll(/^/gm, "  ")}
}`;
}
