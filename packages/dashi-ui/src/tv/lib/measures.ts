/**
 * The TV's screens in points (docs/tv/design.md): 960 × 540 whatever the screen, read from three
 * metres. Words are TYPE's roles at the text size in use; these are the rest.
 */

import { RADIUS, SPACE } from "../../theme/index.ts";

export const TV = {
  /** A TV may crop 5 % at each edge: nothing but the picture goes there. */
  safe: { x: 48, y: 27 },
  /** The ring, wider than the desktop's 2: it is the only pointer. */
  ring: 3,
  /** At rest: how tall the clock's figures stand. */
  clock: 112,
  tile: { width: 164, height: 60, gap: SPACE.inset, disc: 36, glyph: 20, radius: RADIUS.inkCard },
  system: { height: 36, gap: SPACE.inset, glyph: 16 },
  /** Signing in (login.tsx): the faces, then the one chosen beside what is typed and the keys that type it. */
  face: { size: 112, pitch: 152, more: 28 },
  signing: { face: 96, width: 300, field: 44, dot: 9 },
  key: { width: 40, height: 44, gap: SPACE.s },
  /** A PIN's keys: round, and as big as a thumb's aim is wide. */
  pad: { key: 64, gap: SPACE.inset },
  /** The home (home.tsx): its apps, what plays, the person's face. */
  app: { icon: 60, pitch: 96, dot: 4, close: 24 },
  /** A line of the settings, as many as show at once, and how wide they are. */
  line: { height: 40, shown: 8, width: 560, gap: SPACE.xs },
  /** The settings (settings.tsx): the sections' column, a section's line and its knob, the lines of one that show at once. */
  settings: { column: 232, section: 32, knob: 22, shown: 6 },
  player: { height: 76, art: 52, disc: 44, glyph: 18 },
  person: 44,
  /** Every row of the home starts at one left edge and is this wide: five tiles. */
  row: 5 * 164 + 4 * SPACE.inset,
  /** An app's page (page.tsx, grid.tsx): tiles as wide as the home's, a picture over a name of two lines. */
  grid: { width: 164, picture: 96, pad: SPACE.m, gap: SPACE.inset, radius: RADIUS.inkCard },
  /** One thing's page (detail.tsx): its picture, how wide its progress is, and how wide a question's lines run. */
  detail: { picture: 112, bar: 240, question: 560 },
  /** A month (month.tsx): a day's cell, today's disc, the dot under a day with something on it. Seven across. */
  month: { cell: { width: 60, height: 46 }, gap: SPACE.m, disc: 32, dot: 5, radius: RADIUS.inkCardRow },
  /** A picture's tile (pictures.tsx): three by two, as wide as the home's tiles, the words under a named one set in. */
  pictures: { width: 164, height: 108, gap: SPACE.inset, pad: SPACE.xs, radius: RADIUS.inkCardRow },
  /** A film (film.tsx): how wide the list over it is, and the mark before the row in use. */
  film: { menu: 280, mark: 6 },
  /** A list's row (list.tsx): two lines of words after a bar in the row's own colour. */
  list: { pad: SPACE.s, gap: SPACE.m, bar: 4, radius: RADIUS.inkCardRow },
  /**
   * Dashi listening (voice.tsx): the band low on the screen and its least height, the mark at its start and how far
   * the loudness reaches round it, a working dot, the card over the band and a time's column in it, the home's chip.
   */
  voice: { band: 672, height: 64, mark: 40, glyph: 20, loud: 12, dot: 6, card: 460, when: 84, chip: 32 },
} as const;

/** Between the words of what Dashi says (voice.tsx), of the words' size: a space's width. */
export const VOICE = { space: 0.28 } as const;

/**
 * The words' size on a TV to begin with: the smallest is 15 points. A person's larger one is kept up to `most`, past
 * which the home's rows no longer fit.
 */
export const TV_TEXT_SIZE = { least: 1.15, most: 1.3 } as const;

/** The screen TV's measures are for; `tvPoint` is the largest point that fits it on a surface. */
const SCREEN = { width: 960, height: 540 } as const;
export const tvPoint = (surface: { width: number; height: number }): number => Math.min(surface.width / SCREEN.width, surface.height / SCREEN.height);

/** How many of a row show at once; the rest are a step away. */
export const SHOWN = { tiles: 5, glances: 4, apps: 9, faces: 5 } as const;

/** An app's grid: how many tiles across, the rows that show at once, and the lines a name may take. */
export const GRID = { columns: 5, rows: 2, lines: 2 } as const;

/** Pictures: how many across, the rows that show at once with names under them and without, and the lines a name takes in a tile with no picture. */
export const PICTURES = { columns: 5, named: 2, bare: 3, lines: 2 } as const;

/** A list: the rows that show at once; the rest come as the ring reaches an edge. */
export const LIST = { shown: 5 } as const;

/** One thing's page: the lines its summary and what is said about it may take, and how many facts stand side by side. */
export const DETAIL = { summary: 2, body: 4, facts: 4, lines: 5 } as const;

/** At rest the words move a little every minute, so a screen left on doesn't keep their shape. */
const DRIFT: readonly { x: number; y: number }[] = [
  { x: 0, y: 0 },
  { x: 4, y: -2 },
  { x: 8, y: -4 },
  { x: 6, y: -8 },
  { x: 2, y: -6 },
  { x: 10, y: -2 },
];
export const driftAt = (minute: number): { x: number; y: number } => DRIFT[minute % DRIFT.length] ?? { x: 0, y: 0 };

/** The middles of `count` things `pitch` apart, centred: points right of the screen's middle. */
export const centresOf = (count: number, pitch: number): number[] => Array.from({ length: count }, (_, index) => (index - (count - 1) / 2) * pitch);

/** The first of the `shown` in a row of `count`, the ring's one kept in the middle when it can be. */
export const windowStart = (count: number, at: number, shown: number): number => Math.max(0, Math.min(at - Math.floor(shown / 2), count - shown));

/**
 * How tall a surface at the top of the screen must be to hold the voice band's chip alone (voice.tsx), in the
 * surface's own units: the safe area, the chip at the largest text size, and as much again below it.
 */
export const tvVoiceChipHeight = (screen: { width: number; height: number }): number =>
  Math.ceil(tvPoint(screen) * (2 * TV.safe.y + TV.voice.chip * TV_TEXT_SIZE.most));
