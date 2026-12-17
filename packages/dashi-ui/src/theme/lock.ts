/**
 * The Mochi lock (docs/design.html "The lock screen", LK-1 to LK-12; decisions.md D980 to D999): every
 * measure, time and material it is drawn with, from `vision-v1/mochi/lock-*` and `lock2/README.md` (the
 * laptop's screen is 1097 × 686 points). Values only: the shell's lock (`packages/shell/src/lock/`), the
 * login screen (`sign-in/`) and Glance read them. It replaced C · Split's `GLASS.lock` (D980).
 */

/**
 * At rest (LK-1): the wallpaper whole, the date and the clock at the top centre, the weather beside the
 * clock, up to two cards along the foot, you at the foot.
 *
 * - The clock's figures are `clockShare` of the screen's height, from `clockMin` to `clockMax` points, their
 *   top at `clockTop` of the height (LK-2). Inter's figures stand `figure` of the font's size tall, their
 *   top `figureTop` of it under the line's top when the line is as tall as the font is big.
 * - The date: its top `dateAbove` above the clock's (Inter SemiBold 18 / 22).
 * - The weather: `weatherGap` right of the figures, centred on them.
 * - The cards: `card` wide and tall, `cardGap` apart, centred, `cardsAbove` above your face; `cardRadius`
 *   round, `cardPadding` in at the sides and `cardPaddingY` at the top and foot, their glyph `cardGlyph`.
 * - You: a `face` bead, the name `nameGap` under it, one line `lineGap` under that, `foot` from the
 *   screen's foot; with a battery under `lowBattery` % its glyph and number top right, `statusInset` in.
 * - Over a person's photo a breath of the lock's glass gathers behind the date, the weather and your words,
 *   `breath.x` and `breath.y` past them, `breath.radius` round (LK-1's "breath of frost", D995).
 */
const REST = {
  clockShare: 0.235,
  clockMin: 140,
  clockMax: 260,
  clockTop: 0.093,
  figure: 0.727,
  figureTop: 0.136,
  dateAbove: 40,
  weatherGap: 28,
  weatherGlyph: 24,
  card: { width: 200, height: 84 },
  cardGap: 12,
  cardsAbove: 24,
  cardRadius: 18,
  cardPadding: 14,
  cardPaddingY: 12,
  cardGlyph: 13,
  face: 40,
  nameGap: 8,
  lineGap: 2,
  foot: 30,
  lowBattery: 10,
  breath: { x: 12, y: 4, radius: 18 },
} as const;

/**
 * The one live thing (LK-6): a card `width` × `height`, `radius` round, in the middle of the foot's row;
 * a `tile` tile or sleeve, `button` round buttons; a card keeps its place `holdMs` unless one higher comes.
 */
const LIVE = { width: 360, height: 64, radius: 22, tile: 40, button: 34, glyph: 14, padding: 12, holdMs: 10_000 } as const;

/**
 * Reaching to sign in (LK-4): the clock as ink `clock` tall, its top `clockTop` of the height, the date
 * over it; the face `face`, its top `faceTop` of the height, the name `nameGap` under it, the field
 * (`field`, `fieldRadius` round, the go button a `go` disc) `fieldGap` under the name, the line
 * `lineGap` under the field; the status `statusInset` in at the top right; Accessibility and power `bead`
 * beads `beadInset` in at the bottom right, `beadGap` apart; the people `person` faces `beadInset` in at
 * the bottom left.
 */
const REACH = {
  clock: 40,
  clockTop: 0.085,
  dateGap: 4,
  face: 64,
  faceTop: 0.286,
  nameGap: 12,
  field: { width: 280, height: 36 },
  fieldRadius: 18,
  go: 26,
  fieldGap: 14,
  lineGap: 10,
  statusInset: 12,
  statusGlyph: 16,
  bead: 32,
  beadGlyph: 16,
  beadInset: 16,
  beadGap: 8,
  person: 28,
  menuWidth: 168,
} as const;

/**
 * The motion (LK-4's table, in ms from the reach). The frost and the clock's step 0–`clockMs`; the glass
 * turning to ink `inkFrom`–`inkTo`, linear; the rest leaving 0–`leaveMs`; you rising 0–`riseMs`; the field
 * fading in and growing from `fieldGrow` `fieldFrom`–`fieldTo`; the rest arriving `arriveFrom`–`arriveTo`.
 * Back to rest takes `backMs`; 10 s with nothing typed goes back (`idleMs`). A wrong password is the jelly
 * "no" (M3, D1193): the field's ring flinches red at once and holds still `flinchMs`, then shakes in `beats`
 * (points across, each a half-beat, damped), the face nodding `nod` of it with them, settled by `wrongMs`.
 * Under Reduce Motion nothing moves: the ring turns red, no more. Under Reduce Motion the rest fades out
 * 0–`reduced.leaveMs` and the sign-in fades in `reduced.inFrom`–`reduced.inTo`. The pointer reaches once it
 * moves `pointer` points; a frame of the motion is `frameMs`.
 */
const MOTION = {
  totalMs: 300,
  clockMs: 240,
  inkFrom: 66,
  inkTo: 137,
  leaveMs: 100,
  riseMs: 260,
  fieldFrom: 120,
  fieldTo: 280,
  fieldGrow: 0.96,
  arriveFrom: 160,
  arriveTo: 300,
  backMs: 240,
  idleMs: 10_000,
  wrongMs: 340,
  flinchMs: 100,
  beats: [9, -6, 3],
  beatsMs: 200,
  nod: 1 / 3,
  reduced: { leaveMs: 80, inFrom: 80, inTo: 200 },
  pointer: 8,
  frameMs: 16,
} as const;

/**
 * The clock's colour (LK-2): each pixel of the wallpaper, read at `still` size, gives its hue as much as it
 * is colourful (OKLCH chroma over `colourful`), gathered `near` and `far` (σ as shares of the width) and
 * mixed `mix`; the clock takes that hue, a chroma from `chroma.min` to `chroma.max` as strong as the colour
 * round it (full at `chroma.full`), and the mode's lightness `L`, `top` lighter at the figures' top and
 * `foot` at their foot. No colour to give: mauve's hue (`fallbackHue`). Every cell of the clock holds
 * `ratio` against the wallpaper under it, moved at most `reach` in lightness (a busy photo keeps a deep colour
 * rather than turning black). The glass is drawn in `rows` bands of `columns` cells: one colour a band, taken at
 * the clock's middle, so no seam runs down a figure (D987).
 *
 * Where a photo is too busy for that floor even so (a forest by day, snow by night), a plate gathers behind the clock
 * (D1163, D1254): its core reaches `plate.room` past the figures' box and its edge fades over a blur of σ
 * `plate.feather` points. Over a photo that fills the screen it is frost (D1254): the photo itself blurred σ
 * `plate.frost.blur` at saturation `plate.frost.saturation`, as the lock's paper glass is, under the lock's milk by
 * day and black by night at the weakest of `plate.frost.steps` that lets every band hold the bare floor (`ratio`) on
 * the frost (the blur is what the eye sees, as the still sees it). Elsewhere (a video, a photo fitted or centred) it
 * is a wash of milk or black at the weakest of `plate.steps` that holds `plate.ratio` on the photo seen through it
 * (more than the bare floor's: the 96-wide still softens a busy photo's extremes, which the screen shows whole).
 * Calm photos, and Dashi's own wallpapers, get none.
 */
const CLOCK_COLOUR = {
  still: { width: 96, height: 60 },
  colourful: 0.035,
  near: 0.06,
  far: 0.18,
  mix: { near: 0.4, far: 0.6 },
  fallbackHue: 302,
  ratio: 3.3,
  reach: 0.3,
  rows: 12,
  columns: 1,
  plate: {
    steps: [0.25, 0.35, 0.5, 0.65, 0.8, 0.9],
    ratio: 4.5,
    room: { x: 16, y: 10 },
    feather: 36,
    frost: { blur: 20, saturation: 1.6, steps: [0, 0.08, 0.16, 0.25, 0.35, 0.45, 0.55, 0.65, 0.8] },
  },
  light: { L: 0.55, top: 0.045, foot: -0.035, chroma: { min: 0.13, max: 0.2, full: 0.05 } },
  dark: { L: 0.86, top: 0.05, foot: -0.055, chroma: { min: 0.055, max: 0.14, full: 0.05 } },
} as const;

/** Glance (LK-3): the rest layout on true black, the date and the clock white at `ink` (no glass). */
const GLANCE = { ink: 0.6 } as const;

export const LOCK_SCREEN = { rest: REST, live: LIVE, reach: REACH, motion: MOTION, clockColour: CLOCK_COLOUR, glance: GLANCE } as const;
