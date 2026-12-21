/**
 * The six colours Dashi's capsule, questions and jobs may wear (docs/decisions.md D59, D857):
 * Ristretto's mauve (Dashi's own, and the agents'), blue, teal, green, maroon and peach, each worn as
 * its deep words tone under white (@dashios/ui PERSONA_COLORS; CO-14). No free colour: the text is
 * dictation's, pink needs you, red records. settings.json `persona.colour` holds the colour's name;
 * a `#rrggbb` saved before Mochi is read as the six's nearest by hue (`colourOf`, D857).
 */

import { hexToOklch, PERSONA_COLORS, PERSONA_COLOUR_IDS, type PersonaColor, type PersonaColourId, RISTRETTO } from "@dashios/ui";

export type Colour = PersonaColor;

export const COLOUR_IDS = PERSONA_COLOUR_IDS;
export type ColourId = PersonaColourId;

export const COLOURS: readonly Colour[] = PERSONA_COLORS;

/** Mauve: Dashi's own, and what the capsule wears while nothing is chosen. */
export const MAUVE: Colour = COLOURS[0] as Colour;

export const colourById = (id: unknown): Colour | undefined => COLOURS.find((each) => each.id === id);

const HEX = /^#[0-9a-fA-F]{6}$/;

const hueGap = (a: number, b: number): number => {
  const gap = Math.abs(a - b) % 360;
  return gap > 180 ? 360 - gap : gap;
};

/** The colour a stored value names: one of the six by name, or a `#rrggbb` (before Mochi) as the nearest by hue; undefined otherwise. */
export function colourOf(value: unknown): Colour | undefined {
  const named = colourById(value);
  if (named || typeof value !== "string" || !HEX.test(value)) return named;
  const { H } = hexToOklch(value);
  const gap = (colour: Colour): number => hueGap(H, hexToOklch(RISTRETTO[colour.id].light).H);
  return COLOURS.reduce((best, each) => (gap(each) < gap(best) ? each : best), MAUVE);
}
