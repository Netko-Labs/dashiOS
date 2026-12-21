/**
 * How one card is printed: its paper and words, its colour, and whether it is
 * the card on air, whether the house lights are down, whether it asks, and
 * whether it is on the lock screen hiding its private parts. Every part below
 * reads it, so a widget never picks a colour. On air the card keeps its paper
 * and words and glows in its own colour (CO-12, D768, D844: `onAirGlow`), on
 * the lock too (D807); a card that asks is ringed in attention's pink (CO-11,
 * CO-15).
 */

import { GLASS, ON_COLOUR, type RistrettoName, withAlpha } from "@dashios/ui";
import { createContext, useContext } from "react";
import { colourOf, type WidgetColours } from "../shared/inks/index.ts";

export interface CardLook {
  colours: WidgetColours;
  /** The Ristretto colour it wears (CO-11), or null for none. */
  colour: RistrettoName | null;
  /** This card holds the tally: it glows in its colour. */
  air: boolean;
  /** House lights are down (and this card is not on air): its colour is dimmed. */
  houseDown: boolean;
  /** Private nodes are blanks (locked, and not allowed for this one). */
  redact: boolean;
  /** An agent in it asks: the card is ringed pink (CO-11, CO-15). */
  asks?: boolean;
}

export interface CardColours {
  paper: string;
  /** The one number: the colour's ink by day (yellow: the text), its Dark tone by night; the text for a card with none. */
  value: string;
  /** Its glyphs, bars and graphs: the colour's Light tone by day, its Dark tone by night; the text for a card with none. */
  mark: string;
  /** The colour as a fill under white (a calendar's today, NO-3); the text under paper for a card with none. */
  disc: string;
  onDisc: string;
  ink: string;
  secondary: string;
  /** What needn't be read: a blank's line, the standby ring, a redacted card's lock. */
  faint: string;
  /** "needs you": attention's pink as words (CO-15), never dimmed. */
  attention: string;
  hairline: string;
  /** Unlit dots. */
  off: string;
  /** A filled button: the accent under white (CO-11). */
  fill: string;
  onFill: string;
}

/** Hex with an alpha byte: "#RRGGBB" and 0–1. */
export const alpha = (hex: string, share: number): string =>
  `${hex.slice(0, 7)}${Math.round(share * 255)
    .toString(16)
    .padStart(2, "0")}`;

/**
 * The glow of a card on air (CO-12, `GLASS.onAir`, D844): a shadow `0 0 30 3` in its own colour (its Light tone
 * at 60 % by day, its Dark tone at 55 % by night; the text for a card with none). Nothing off air.
 */
export function onAirGlow(look: CardLook): string | null {
  if (!look.air) return null;
  const { colours } = look;
  const colour = look.colour ? colours.mark[look.colour] : colours.text.ink;
  const { blur, spread } = GLASS.onAir;
  return `0 0 ${blur} ${spread} ${withAlpha(colour, GLASS.onAir[colours.mode])}`;
}

/** The pink ring round a card that asks (CO-11, CO-15): attention's Light tone by day, its Dark tone by night. */
export const askRing = (look: CardLook): string | null => (look.asks ? look.colours.mark.pink : null);

export function cardColours(look: CardLook): CardColours {
  const { colours } = look;
  const text = colours.text;
  const house = { down: look.houseDown, onAir: look.air };
  return {
    paper: colours.paper,
    // The one number is ink (D1106): the card's colour is on its glyph, its bars and its graphs, not on the digits.
    value: text.ink,
    mark: colourOf(colours, look.colour, house, "mark"),
    disc: look.colour ? colours.disc[look.colour] : text.ink,
    onDisc: look.colour ? ON_COLOUR : colours.paper,
    ink: text.ink,
    secondary: text.secondary,
    faint: text.faint,
    attention: colours.value.pink,
    hairline: text.hairline,
    off: alpha(text.ink, 0.19),
    fill: colours.fill,
    onFill: colours.onFill,
  };
}

const Look = createContext<CardColours | null>(null);
export const LookProvider = Look.Provider;
const Redact = createContext(false);
export const RedactProvider = Redact.Provider;

/** The card's colours; plain paper and ink outside a card. */
export function useCard(): CardColours {
  const colours = useContext(Look);
  if (!colours) throw new Error("a widget part outside a card");
  return colours;
}

export const useRedacted = (): boolean => useContext(Redact);

/** The lock a redacted card wears in its corner (card.tsx): inset from the card's edges, and its size. */
export const REDACT_LOCK = { inset: 12, size: 11 } as const;
