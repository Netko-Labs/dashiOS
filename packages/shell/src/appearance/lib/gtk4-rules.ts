/**
 * GTK 4's and libadwaita's window buttons as Dashi's shapes (M4, D1192,
 * D1280): the rules of Dashi's block in `~/.config/gtk-4.0/gtk.css`
 * (gtk-css.ts). Both modes are in the file; GTK 4 answers the dark media
 * query from the portal.
 *
 * GTK 4 draws each control as a `button` holding an `image`
 * (GtkWindowControls, in GtkHeaderBar and AdwHeaderBar alike), and gives the
 * controls and their buttons the header bar's whole height (47 in libadwaita,
 * where comp's bar is 28 and a unified toolbar 38); only the image is centred.
 * The shapes sit straight on the header bar (no pebble since D1450), their
 * centres 20, 40 and 60 px from the window's edge as comp's. The image is the
 * shape, sized and rounded per control, its icon hidden; reached, it lights in
 * its colour, grows to whole pixels (`growth`, about 1.18) and wears its
 * glyph, an SVG inline (GTK 4 reads `data:` URLs).
 */

import { WINDOW_LIGHTS, type WindowLights } from "@dashios/ui";
import { CONTROLS, type Control, colorOf, glyphSvg, growth, SHAPES } from "./gtk-shapes.ts";

/** A button's box around its shape: 14 wide, so centres fall 20 apart with the padding. */
const SLOT = 14;
const REACH = 3;
/** The room before the first button and after the last: their shapes' centres 12 from the controls' ends. */
const END = 2;
/** Where the controls start: libadwaita's and adw-gtk3's header bars (and GTK's own) start their content 6 px in, so close's centre is 20 in. */
const LEAD = 2;

/** A picture as a CSS url GTK 4 reads inline. */
const dataUrl = (picture: string): string => `url("data:image/svg+xml;base64,${Buffer.from(picture).toString("base64")}")`;

/** The shape reached: lit in its colour, under its glyph (none on the bar). */
function lit(control: Control, lights: WindowLights): string {
  const glyph = glyphSvg(control, lights.glyph);
  const picture = glyph === null ? "" : ` background-image: ${dataUrl(glyph)};`;
  return `windowcontrols > button.${control}:hover > image { background-color: ${colorOf(lights, control)};${picture} }`;
}

/** One mode's colours: the shapes asleep in ink, faint behind a window not in front, the one reached lit. */
function gtk4ShapeColors(lights: WindowLights): string {
  return [
    `windowcontrols > button > image { background-color: ${lights.rest}; }`,
    `windowcontrols > button:backdrop > image { background-color: ${lights.inactive}; }`,
    ...CONTROLS.map((control) => lit(control, lights)),
  ].join("\n");
}

/** A shape's size and rounding (its icon sized to fit, and hidden), and its growth when reached. */
function shapeRules(control: Control): string {
  const { width, height, radius } = SHAPES[control];
  const grown = Number(growth(control).toFixed(4));
  return `windowcontrols > button.${control} > image { min-width: ${width}px; min-height: ${height}px; -gtk-icon-size: ${Math.min(width, height)}px; border-radius: ${radius}px; }
windowcontrols > button.${control}:hover > image { transform: scale(${grown}); }`;
}

/** The block's rules for libadwaita and GTK 4, Light's colours and Dark's under the dark media query. */
export function gtk4Rules(): string {
  return `windowcontrols {
  border-spacing: 0;
  padding: 0;
  background: none;
  box-shadow: none;
}
windowcontrols.start { margin-left: ${LEAD}px; }
windowcontrols.end { margin-right: ${LEAD}px; }
windowcontrols > button {
  min-width: ${SLOT}px;
  min-height: ${SLOT}px;
  padding: ${REACH}px;
  margin: 0;
  border: none;
  background: none;
  box-shadow: none;
}
windowcontrols > button:first-child { margin-left: ${END}px; }
windowcontrols > button:last-child { margin-right: ${END}px; }
windowcontrols > button > image {
  padding: 0;
  margin: 0;
  color: transparent;
  -gtk-icon-filter: opacity(0);
  box-shadow: none;
  background-repeat: no-repeat;
  background-position: center;
  background-size: 100% 100%;
  transition: background-color 120ms ease-out, transform 120ms ease-out;
}
${CONTROLS.map(shapeRules).join("\n")}
windowcontrols > button:active > image { filter: brightness(0.9); }
${gtk4ShapeColors(WINDOW_LIGHTS.light)}
@media (prefers-color-scheme: dark) {
${gtk4ShapeColors(WINDOW_LIGHTS.dark).replaceAll(/^/gm, "  ")}
}`;
}
