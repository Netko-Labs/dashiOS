/**
 * The fixed colour sets modules used to keep to themselves (CO-5), on Ristretto (CO-1): Terminal's ground, ink
 * and sixteen ANSI colours, the file icons' pages and folders, the persona's six colours, and the capsule's own
 * inks. They live here, in the theme, so no hex is written outside it (H21) and contrast.test.ts measures them
 * all. Each module still decides how to use its set.
 */

import { over } from "./lib/oklch.ts";
import { RISTRETTO, RISTRETTO_GLASS, RISTRETTO_NEUTRALS, RISTRETTO_TERMINAL, type RistrettoName } from "./ristretto.ts";
import { ON_COLOUR, toneOf } from "./tones.ts";

/** A terminal's colours: its ground and ink, the cursor, and the 16 ANSI colours programs name. */
export interface TerminalColors {
  ground: string;
  ink: string;
  /** Rosewater (D854): a block that draws the letter under it in the ground's colour. */
  cursor: string;
  /** Black, red, green, yellow, blue, magenta, cyan, white, then the bright eight. */
  ansi: readonly string[];
}

/**
 * Ristretto's sixteen (`RISTRETTO_TERMINAL`, design.html "Terminal colours"; D854): the ground white by day and
 * true black by night, its ink Ristretto's text, the cursor rosewater. By day 0 to 7 are the inks and 8 to 15 the
 * Light tones walked to 3:1; by night 0 to 7 the Dark tones and the bright eight a step lighter.
 */
export const TERMINAL: Readonly<Record<"light" | "dark", TerminalColors>> = {
  light: {
    ground: RISTRETTO_TERMINAL.light.ground,
    ink: RISTRETTO_TERMINAL.light.text,
    cursor: RISTRETTO_TERMINAL.light.cursor,
    ansi: [...RISTRETTO_TERMINAL.light.normal, ...RISTRETTO_TERMINAL.light.bright],
  },
  dark: {
    ground: RISTRETTO_TERMINAL.dark.ground,
    ink: RISTRETTO_TERMINAL.dark.text,
    cursor: RISTRETTO_TERMINAL.dark.cursor,
    ansi: [...RISTRETTO_TERMINAL.dark.normal, ...RISTRETTO_TERMINAL.dark.bright],
  },
};

/** The file categories with a glyph of their own. */
export type FileCategory = "image" | "audio" | "video" | "archive" | "code" | "text" | "document";

/**
 * The colour each category's glyph wears (D853): as the Files frames draw them (a document's PDF label pink, text
 * lavender lines, code green brackets), and where they are silent audio pink, video sapphire, an archive peach;
 * a picture teal.
 */
export const FILE_COLOURS: Readonly<Record<FileCategory, RistrettoName>> = {
  image: "teal",
  audio: "pink",
  video: "sapphire",
  archive: "peach",
  code: "green",
  text: "lavender",
  document: "pink",
};

/** A file icon's colours in one mode: the page, its edge and fold, the folder's two layers, an emblem, each category's glyph. */
export interface FileIconColors {
  page: [string, string];
  edge: string;
  fold: string;
  folderBack: [string, string];
  folderFront: [string, string];
  emblem: string;
  /** A category's glyph: its colour's Light tone on the page by day, its Dark tone by night. */
  glyphs: Readonly<Record<FileCategory, string>>;
}

const DAY = RISTRETTO_NEUTRALS.light;
const BLUE = RISTRETTO.blue;
const { milk, smoke } = RISTRETTO_GLASS;
const BLACK = "#000000";

const glyphsOf = (dark: boolean): Record<FileCategory, string> => {
  const glyphs = {} as Record<FileCategory, string>;
  for (const [category, name] of Object.entries(FILE_COLOURS) as [FileCategory, RistrettoName][]) glyphs[category] = toneOf(name, dark).mark;
  return glyphs;
};

/** Blue folders (the Files frames): by day blue's Light tone before its Dark tone; by night its Dark tone before a deeper blue. Pages milk by day, smoke by night. */
export const FILE_ICONS: Readonly<Record<"light" | "dark", FileIconColors>> = {
  light: {
    page: [ON_COLOUR, milk],
    edge: `${DAY.text}29`,
    fold: over(DAY.text, 0.1, milk),
    folderBack: [BLUE.dark, BLUE.deep.words],
    folderFront: [BLUE.light, BLUE.ink.light],
    emblem: `${ON_COLOUR}D9`,
    glyphs: glyphsOf(false),
  },
  dark: {
    page: [over(ON_COLOUR, 0.06, smoke), smoke],
    edge: `${ON_COLOUR}29`,
    fold: over(ON_COLOUR, 0.16, smoke),
    folderBack: [over(BLUE.dark, 0.55, BLACK), over(BLUE.dark, 0.45, BLACK)],
    folderFront: [BLUE.dark, BLUE.deep.glyphs],
    emblem: `${ON_COLOUR}D9`,
    glyphs: glyphsOf(true),
  },
};

/** The persona's six (D857): Ristretto's names. */
export const PERSONA_COLOUR_IDS = ["mauve", "blue", "teal", "green", "maroon", "peach"] as const satisfies readonly RistrettoName[];
export type PersonaColourId = (typeof PERSONA_COLOUR_IDS)[number];

/** One of the persona's colours (decisions.md D59, D857): its fill, the soft words on it, the mark on a white disc, a glow. */
export interface PersonaColor {
  id: PersonaColourId;
  name: string;
  /** The capsule's and the card's fill, both modes: the colour's deep words tone, white words 4.5:1 on it (CO-14). */
  fill: string;
  /** Words that are not the point, on the fill: white (CAPSULE.softOnFill). */
  soft: string;
  /** The mark on the white disc: the colour's deep tone. */
  deep: string;
  /** A glow round what it lights: its Dark tone at 50 %. */
  glow: string;
}

/** The six colours Dashi's capsule, questions and jobs may wear, mauve (the agents' own) first. */
export const PERSONA_COLORS: readonly PersonaColor[] = PERSONA_COLOUR_IDS.map((id) => ({
  id,
  name: `${id.charAt(0).toUpperCase()}${id.slice(1)}`,
  fill: RISTRETTO[id].deep.words,
  soft: ON_COLOUR,
  deep: RISTRETTO[id].deep.words,
  glow: `${RISTRETTO[id].dark}80`,
}));

/**
 * The capsule's own inks (D857): dictation's fill (the text by day, milk by night) and the words on it, the
 * light line round a fill, the check, and Dashi's own fill (mauve's deep tone) for a persona nobody chose. Its soft
 * words hold 4.5:1 (CO-6 over the 66 % and 80 % whites the table first said, which fell to 3.8 and 3.3:1: D870).
 */
export const CAPSULE = {
  ink: DAY.text,
  paper: milk,
  white: ON_COLOUR,
  /** Words that are not the point: on the text's fill by day Ristretto's Dark sub (4.72:1), on milk its sub (5.25:1). */
  softOnInk: RISTRETTO_NEUTRALS.dark.sub,
  softOnPaper: DAY.sub,
  /** On a persona's deep fill: white, the only words its 4.5:1 leaves room for; set apart by weight, not by alpha. */
  softOnFill: ON_COLOUR,
  /** The light line round the capsule's fill: white at 35 %. */
  rimOnFill: `${ON_COLOUR}59`,
  /** Done: green's ink on milk, green's Dark tone on the text's fill. */
  okOnPaper: RISTRETTO.green.ink.light,
  okOnInk: RISTRETTO.green.dark,
  /** Dashi's own fill: mauve's deep tone. */
  dashiFill: RISTRETTO.mauve.deep.words,
} as const;
