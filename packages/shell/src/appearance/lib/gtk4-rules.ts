/**
 * GTK 4's and libadwaita's window buttons as Dashi's shapes (M4, D1192,
 * D1280): the rules of Dashi's block in `~/.config/gtk-4.0/gtk.css`
 * (gtk-css.ts). Both modes are in the file; GTK 4 answers the dark media
 * query from the portal.
 *
 * GTK 4 draws each control as a `button` holding an `image`
 * (GtkWindowControls, in GtkHeaderBar and AdwHeaderBar alike). The controls
 * are as tall as the header bar (47 in libadwaita, where comp's bar is 28 and
 * a unified toolbar 38), but each button is centred in it, so the pebble is
 * the buttons themselves: three slices of one 64 × 22 pill (paint.rs
 * `PEBBLE`), its ends rounded on the first and the last, its edge their
 * border, starting 8 px in as comp's does. The image is the shape, sized and
 * rounded per control, its icon hidden; reached, it lights in its colour,
 * grows 1.18 and wears its glyph, an SVG inline (GTK 4 reads `data:` URLs).
 */

import { WINDOW_LIGHTS, type WindowLights } from "@dashi/ui";
import { CONTROLS, type Control, colorOf, glyphSvg, HOVER_SCALE, SHAPES } from "./gtk-shapes.ts";

/** A button's box around its shape: 14 wide, so centres fall 20 apart with the padding. */
const SLOT = 14;
const REACH = 3;
/** The pebble (paint.rs `PEBBLE`): 22 tall, its ends 2 px further out than a middle slice's, 64 wide in all. */
const PEBBLE_HEIGHT = 22;
const PEBBLE_END = 2;
/** Its edge, a hairline inside it (comp's `rounded_ring`). */
const EDGE = 1;
/** Where the controls start: libadwaita's and adw-gtk3's header bars (and GTK's own) start their content 6 px in; comp's pebble starts at 8. */
const LEAD = 2;

/** A picture as a CSS url GTK 4 reads inline. */
const dataUrl = (picture: string): string => `url("data:image/svg+xml;base64,${Buffer.from(picture).toString("base64")}")`;

/** A colour with its alpha halved: the pebble behind a window not in front (paint.rs `palette`). */
export function halfThere(hex: string): string {
  const alpha = hex.length === 9 ? Number.parseInt(hex.slice(7, 9), 16) : 255;
  return `${hex.slice(0, 7)}${Math.floor(alpha / 2)
    .toString(16)
    .padStart(2, "0")
    .toUpperCase()}`;
}

/** The shape reached: lit in its colour, under its glyph (none on the bar). */
function lit(control: Control, lights: WindowLights): string {
  const glyph = glyphSvg(control, lights.glyph);
  const picture = glyph === null ? "" : ` background-image: ${dataUrl(glyph)};`;
  return `windowcontrols > button.${control}:hover > image { background-color: ${colorOf(lights, control)};${picture} }`;
}

/** One mode's colours: the pebble and its edge, the shapes asleep in ink, faint behind a window not in front, the one reached lit. */
function gtk4ShapeColors(lights: WindowLights): string {
  return [
    `windowcontrols > button { background-color: ${lights.pebble}; border-color: ${lights.edge}; }`,
    `windowcontrols > button:backdrop { background-color: ${halfThere(lights.pebble)}; }`,
    `windowcontrols > button > image { background-color: ${lights.rest}; }`,
    `windowcontrols > button:backdrop > image { background-color: ${lights.inactive}; }`,
    ...CONTROLS.map((control) => lit(control, lights)),
  ].join("\n");
}

/** A shape's size and rounding (its icon sized to fit, and hidden). */
function shapeRules(control: Control): string {
  const { width, height, radius } = SHAPES[control];
  return `windowcontrols > button.${control} > image { min-width: ${width}px; min-height: ${height}px; -gtk-icon-size: ${Math.min(width, height)}px; border-radius: ${radius}px; }`;
}

/** The block's rules for libadwaita and GTK 4, Light's colours and Dark's under the dark media query. */
export function gtk4Rules(): string {
  const inner = PEBBLE_HEIGHT - 2 * EDGE;
  const vertical = (inner - (SLOT + 2)) / 2;
  return `windowcontrols { border-spacing: 0; padding: 0; background: none; box-shadow: none; }
windowcontrols.start { margin-left: ${LEAD}px; }
windowcontrols.end { margin-right: ${LEAD}px; }
windowcontrols > button {
  min-width: ${SLOT}px;
  min-height: ${SLOT + 2}px;
  padding: ${vertical}px ${REACH}px;
  margin: 0;
  border-style: solid;
  border-width: ${EDGE}px 0;
  border-radius: 0;
  background-image: none;
  box-shadow: none;
}
windowcontrols > button:first-child { border-left-width: ${EDGE}px; padding-left: ${REACH + PEBBLE_END - EDGE}px; border-top-left-radius: ${PEBBLE_HEIGHT / 2}px; border-bottom-left-radius: ${PEBBLE_HEIGHT / 2}px; }
windowcontrols > button:last-child { border-right-width: ${EDGE}px; padding-right: ${REACH + PEBBLE_END - EDGE}px; border-top-right-radius: ${PEBBLE_HEIGHT / 2}px; border-bottom-right-radius: ${PEBBLE_HEIGHT / 2}px; }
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
windowcontrols > button:hover > image { transform: scale(${HOVER_SCALE}); }
windowcontrols > button:active > image { filter: brightness(0.9); }
${gtk4ShapeColors(WINDOW_LIGHTS.light)}
@media (prefers-color-scheme: dark) {
${gtk4ShapeColors(WINDOW_LIGHTS.dark).replaceAll(/^/gm, "  ")}
}`;
}
