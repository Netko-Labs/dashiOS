/**
 * The panel look's colours (TK-2; docs/design.html "Control Center" and
 * "Settings"), on Ristretto (CO-1): the window's ground for the panel, off
 * tiles a card on it, on tiles in the one "on" (the accent's `selection`
 * under `onAccent`, the same in every kit), sliders filled with white by day
 * and milk by night under the text (D841; under Increase contrast, the
 * text's ink under white by day, D1161, D1250), and the keyboard's ring,
 * `focusRing`. Control Center, the battery panel, its pages and Settings draw
 * with them; Settings adds its window, its cards (by night Ristretto's card,
 * #0E0E13, not the off tile's raised step), its sidebar and a knob's resting
 * circle. A tile that is on wears its pane's colour on its knob (CC-1:
 * `toneOf(…).tile` under a white glyph), not this "on".
 */

import type { AccentName } from "./accent/index.ts";
import { onOf } from "./colors.ts";
import { GLASS } from "./glass.ts";
import { darkColors, lightColors, TRUE_BLACK } from "./palette.ts";
import { paletteFor } from "./palette-for.ts";
import { RISTRETTO_GLASS, RISTRETTO_NEUTRALS } from "./ristretto.ts";
import { ON_COLOUR } from "./tones.ts";

export interface ControlPalette {
  /** The panel. */
  surface: string;
  /** An off tile, a page row, a slider's track. */
  off: string;
  offInk: string;
  /** An on tile, a chosen pill, a switch that is on: the one "on" (CO-1). */
  on: string;
  onInk: string;
  /** The knob on an on tile, and on an off one. */
  knobOn: string;
  knobOff: string;
  /** A slider's fill and the words on it. */
  fill: string;
  fillInk: string;
  /** Text on the surface, and quieter. */
  text: string;
  muted: string;
  /** Hairlines, a gauge's track. */
  line: string;
  /** The disc a slider's glyph and a flat slider's label sit on. */
  chip: string;
  /** The keyboard's ring. */
  focus: string;
  /** Settings' window, behind its cards. */
  window: string;
  /** A card of Settings' rows (and the Installer's): the card's white by day, Ristretto's card by night (SE tokens). */
  card: string;
  /** Settings' sidebar. */
  sidebar: string;
  /** A knob's circle at rest, a Settings row's glyph (#F2F2F4 on the card by day, #202025 by night, as the frames draw it). */
  knobRest: string;
  /** The soft wash of the text on the row a link or the search lands on (lavender stays the keyboard's). */
  lit: string;
  /**
   * A well in a tile's ground (the Mochi frames' Control Center): an off knob's disc and a slider's track, the text at
   * 8 % by day and white at 12 % by night, so a white fill and a white tile still show on it.
   */
  well: string;
  /** A tile's hairline in the frames: the text at 6 % by day, white at 6 % by night. */
  tileEdge: string;
  /** On glass only: the glass control edge (CO-6, CC-1), a knob's, an outline pill's and an off switch's outline. */
  edge?: string;
}

/** The knob's wash on an on tile: white, faint (the on fill carries white words, CO-14). */
const KNOB_ON = `${ON_COLOUR}2E`;

const DAY = RISTRETTO_NEUTRALS.light;

/** By day: the window's ground, white cards and off tiles, Ristretto's text and sub; a slider fills with white. */
export const LIGHT_CONTROLS: ControlPalette = {
  surface: DAY.window,
  off: DAY.card,
  offInk: DAY.text,
  ...onOf(lightColors),
  knobOn: KNOB_ON,
  knobOff: `${DAY.text}0F`,
  fill: ON_COLOUR,
  fillInk: DAY.text,
  text: DAY.text,
  muted: DAY.sub,
  line: DAY.line,
  chip: DAY.window,
  focus: lightColors.focusRing,
  window: DAY.window,
  card: DAY.card,
  sidebar: GLASS.levels.thick.light.solid,
  knobRest: `${DAY.text}11`,
  lit: `${DAY.text}17`,
  well: `${DAY.text}14`,
  tileEdge: `${DAY.text}0F`,
};

/**
 * Dark is true black: the panel and Settings' window are the black ground
 * itself, the sidebar Ristretto's card, off tiles its raised step; a slider
 * fills with milk under the day's text (D841: paper, not a colour, so no
 * black on colour); the panel's edge is a hairline (`line`), since its
 * shadow has nothing to darken.
 */
export const DARK_CONTROLS: ControlPalette = {
  surface: TRUE_BLACK.ground,
  off: TRUE_BLACK.raised,
  offInk: TRUE_BLACK.ink,
  ...onOf(darkColors),
  knobOn: KNOB_ON,
  knobOff: `${ON_COLOUR}0D`,
  fill: RISTRETTO_GLASS.milk,
  fillInk: DAY.text,
  text: TRUE_BLACK.ink,
  muted: RISTRETTO_NEUTRALS.dark.sub,
  line: TRUE_BLACK.edge,
  chip: TRUE_BLACK.ground,
  focus: darkColors.focusRing,
  window: TRUE_BLACK.ground,
  card: TRUE_BLACK.lift,
  sidebar: TRUE_BLACK.lift,
  knobRest: `${ON_COLOUR}13`,
  lit: `${TRUE_BLACK.ink}1F`,
  well: `${ON_COLOUR}1F`,
  tileEdge: `${ON_COLOUR}0F`,
};

const contrasted = new WeakMap<ControlPalette, ControlPalette>();

/**
 * Increase contrast (D1162, D1250): a tile's and a card's hairline is an edge that holds 3:1, the glass control edge on
 * glass (CO-6) and the control edge on a window or a card, where the frames' 6 % hairline held about 1.1:1; and by day
 * a slider fills with the text's ink under white (D1161: the frames' white fill held 1.32:1 on lilac glass). By night
 * its milk fill under the day's text already holds.
 */
export function contrastControls(base: ControlPalette, dark: boolean): ControlPalette {
  const known = contrasted.get(base);
  if (known) return known;
  const ink = dark ? {} : { fill: DAY.text, fillInk: ON_COLOUR };
  const palette = { ...base, ...ink, tileEdge: base.edge ?? paletteFor(dark, null).controlEdge };
  contrasted.set(base, palette);
  return palette;
}

const accented = new Map<string, ControlPalette>();

/** The panel look's colours in a mode, with the person's accent drawn into "on" as every kit draws it (paletteFor). */
export function controlPalette(dark: boolean, accent: AccentName | null = null): ControlPalette {
  const base = dark ? DARK_CONTROLS : LIGHT_CONTROLS;
  const { on, onInk } = onOf(paletteFor(dark, accent));
  if (on === base.on && onInk === base.onInk) return base;
  const key = `${on}|${onInk}|${dark}`;
  let palette = accented.get(key);
  if (!palette) {
    palette = { ...base, on, onInk };
    accented.set(key, palette);
  }
  return palette;
}
