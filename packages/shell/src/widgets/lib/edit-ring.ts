/**
 * The ring of widget edit mode (frost-objects board 22, D792): round the card being edited and the gallery's
 * picked size, `width` of the text colour, `out` outside the card, its corner the card's plus that. The text,
 * never the accent: editing isn't choosing (CO-9, D767); lavender stays the keyboard's (KB-2).
 */

import { RADIUS } from "@dashios/ui";

/** How far outside the card the ring stands. */
const OUT = 3;

export const EDIT_RING = {
  width: 2,
  out: OUT,
  /** The ring's corner round a card (one row: `row`). */
  radius: (row: boolean): number => (row ? RADIUS.inkCardRow : RADIUS.inkCard) + OUT,
} as const;
