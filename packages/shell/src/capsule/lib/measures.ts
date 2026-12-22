/**
 * The capsule's and the card's measures and colours (docs/design.html, "The capsule"):
 * the design's (dashi-0.9.0-design/round3/pill-v2/src/01-pill.css, 02-v2.css) in points,
 * its 41 px being 28 points.
 */

import { CAPSULE as CAPSULE_INKS, type PersonaColourId, RISTRETTO, SPACE, TYPE } from "@dashios/ui";

/** The one line. */
export const CAPSULE = {
  height: 31,
  paddingX: 13,
  gap: SPACE.m,
  fontSize: TYPE.body.size,
  rim: 1.5,
  /** The widest the capsule gets at home, and the most of the words it shows. */
  maxWidth: 700,
  tail: 400,
  /** Beside the Dock. */
  seatMaxWidth: 350,
  seatTail: 180,
  /** Dashi's disc, led by its mark. */
  disc: 22,
  discGlyph: 12,
  /** Five dots, and how tall the middle one gets at the loudest. */
  dot: 4,
  dotGap: 4,
  dotsHeight: 19,
  /** The pink ring of something that needs the person (CO-15). */
  ring: 3,
} as const;

/** What must be answered or read in full. */
export const CARD = {
  width: 470,
  /** At most this size (pill-v2 README): six lines of message, four choices. */
  maxWidth: 520,
  maxHeight: 240,
  radius: 17.5,
  /** Its rim in the persona's colour, and the lavender focus rim that replaces it while it has the keyboard (CP-11, KB-2). */
  rim: 1.5,
  focusRim: 3,
  paddingX: 12,
  paddingTop: SPACE.m,
  paddingBottom: SPACE.gap,
  fontSize: TYPE.body.size,
  headSize: TYPE.caption.size,
  /** Who speaks: the head's 11 and a half step (pill-v2). */
  whoSize: TYPE.panel.detail.size,
  /** A choice's words, a step under the card's 13. */
  choiceSize: TYPE.secondary.size,
  questionSize: TYPE.panel.name.size,
  messageSize: TYPE.panel.body.size,
  hintSize: TYPE.panel.micro.size,
  disc: 20,
  choice: 27,
  /** How far it stands over the Dock's top edge. */
  onDock: 8,
  /** What fits while its buttons are live. */
  lines: 6,
  lineChars: 68,
  choices: 4,
} as const;

/** Where things sit from the screen's bottom edge, with the Dock's own measures. */
export const SEAT = {
  /** Home: this far above the Dock. */
  aboveDock: 9,
  /** In the Dock's row, beside it. */
  row: 21,
  beside: 12,
  /** The least room beside the Dock that is a seat. */
  least: 200,
  /** One step up from home. */
  step: 62,
  /** A card with no Dock to stand on: against the edge. */
  edge: 11,
  /** The volume indicator, small, this far above the capsule or the card. */
  aboveCapsule: 8,
} as const;

/** The layer surface: the screen's width, this tall, see-through; the pointer is taken only on what is drawn. */
export const SURFACE_HEIGHT = 340;

export const INK = CAPSULE_INKS.ink;
const PAPER = CAPSULE_INKS.paper;
const WHITE = CAPSULE_INKS.white;
/** Something that needs the person (CO-15): the asking disc is pink's deep tone under a white "?" in both modes (D837). */
const ASKS = RISTRETTO.pink.deep.words;

export interface CapsuleColours {
  fill: string;
  text: string;
  /** Words that are not the point. */
  soft: string;
  rim: string;
  /** The primary button. */
  primary: string;
  onPrimary: string;
  ok: string;
  /** The disc of something that asks: pink's deep tone, under a white "?". */
  asks: string;
  /** The dot before words that wait: pink on dictation's capsule, white on Dashi's colour (CO-14: no colour on a colour). */
  waits: string;
}

/** Dashi's capsule's fill for a persona's colour: its deep words tone, white words 4.5:1 on it in both modes (D857, CO-14). */
export const dashiFill = (colour: PersonaColourId): string => RISTRETTO[colour].deep.words;

/**
 * Dictation's capsule (D857): the text's colour by day and milk by night, its words white on the one and the
 * text on the other. It types your words. The primary button is the words' colour with the fill's on it.
 */
export function inkColours(dark: boolean): CapsuleColours {
  return dark
    ? {
        fill: PAPER,
        text: INK,
        soft: CAPSULE_INKS.softOnPaper,
        rim: INK,
        primary: INK,
        onPrimary: PAPER,
        ok: CAPSULE_INKS.okOnPaper,
        asks: ASKS,
        waits: RISTRETTO.pink.ink.light,
      }
    : {
        fill: INK,
        text: WHITE,
        soft: CAPSULE_INKS.softOnInk,
        rim: CAPSULE_INKS.rimOnFill,
        primary: WHITE,
        onPrimary: INK,
        ok: CAPSULE_INKS.okOnInk,
        asks: ASKS,
        waits: RISTRETTO.pink.dark,
      };
}

/** Dashi's capsule: the persona's colour's deep tone under white, the same in both modes (D857). It does things. */
export function dashiColours(colour: PersonaColourId): CapsuleColours {
  const fill = dashiFill(colour);
  return {
    fill,
    text: WHITE,
    soft: CAPSULE_INKS.softOnFill,
    rim: CAPSULE_INKS.rimOnFill,
    primary: WHITE,
    onPrimary: fill,
    ok: WHITE,
    asks: ASKS,
    waits: WHITE,
  };
}
