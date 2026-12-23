/**
 * The login screen's two steps (docs/design.html LK-3, LK-13; decisions.md D1832): every measure and time it is drawn
 * with. Measures are hundredths of the screen's shorter side, so it reads the same on a laptop and on a monitor across
 * the desk; `sign-in/lib/unit.ts` turns them into points and grows the words with Text size. Values only.
 */

/** Where a person stands in the picker: `x` from the middle, `size` of the chosen face, their name `words` big, `lift` up. */
export interface PickerPlace {
  x: number;
  size: number;
  words: number;
  lift: number;
  opacity: number;
}

const role = (size: number, line: number) => ({ size, line }) as const;

/**
 * Step 1, at rest: one block `inset` in from the left and the foot. The date over the clock (Inter Display Light,
 * `nudge` left so its figures start where the words do), the cards under it, then "Press any key".
 */
const REST = {
  inset: 7,
  date: role(3.4, 4.4),
  clock: { ...role(30, 29), nudge: -0.9 },
  cardsAbove: 2.4,
  cardGap: 1.6,
  card: { width: 28.8, height: 13, radius: 2.6, paddingX: 2, paddingY: 1.7, glyph: 2.2, glyphGap: 1 },
  label: role(1.8, 2.2),
  figure: role(4, 4),
  line: role(1.9, 2.4),
  prompt: role(2.4, 3.2),
  promptAbove: 3.4,
} as const;

/**
 * Step 2, signing in: the day and the time in the top corners, a block `block` tall in the middle (the picker, the
 * field `fieldAbove` under it, the line `hintAbove` under that), the beads in the bottom corners.
 */
const SIGN_IN = {
  side: 7,
  edge: 6,
  corner: role(2.6, 3.4),
  block: 44,
  picker: 24.4,
  face: 17,
  name: role(3.8, 4.8),
  nameTop: 19.4,
  field: { width: 44, height: 6.4, padding: 2.8, words: 2.4, go: 4.8, glyph: 2.6, ring: 0.35 },
  fieldAbove: 3.4,
  hint: role(2.2, 3),
  hintAbove: 2,
  chip: { height: 3.8, padding: 1.6, words: role(2, 2.6) },
  chipAbove: 1.4,
  bead: 6.4,
  beadGlyph: 3,
  beadGap: 1.6,
} as const;

/** How dim the next person is, and the one after. */
const DIMMED = { opacity: { next: 0.82, after: 0.64 } } as const;

/** The chosen person in the middle, then their neighbours outward; anyone further waits at `HIDDEN`, unseen. */
const PLACES: readonly PickerPlace[] = [
  { x: 0, size: 1, words: 1, lift: 0, opacity: 1 },
  { x: 20, size: 0.62, words: 0.6, lift: 3.9, opacity: DIMMED.opacity.next },
  { x: 36.5, size: 0.5, words: 0.55, lift: 4.9, opacity: DIMMED.opacity.after },
];
const HIDDEN: PickerPlace = { x: 47, size: 0.4, words: 0.5, lift: 5, opacity: 0 };

/** The room for a name before it is cut: the chosen one's as wide as the field, a neighbour's up to the next. */
const NAME_ROOM = { chosen: 44, neighbour: 15.5 } as const;

/** One step fading into the other, and the row sliding to the person chosen (ease-out cubic). */
const MOTION = { stepMs: 240, slideMs: 240 } as const;

export const LOGIN_SCREEN = { rest: REST, signIn: SIGN_IN, places: PLACES, hidden: HIDDEN, nameRoom: NAME_ROOM, motion: MOTION } as const;
