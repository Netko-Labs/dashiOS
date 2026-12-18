/**
 * Dashi's colours, in a Light and a Dark set that fill the same names: Ristretto's (docs/design.html "Colour",
 * CO-1; decisions.md D860), on milk by day and on true black by night. Every value is one of `ristretto.ts`'s
 * tones or neutrals (at an alpha where it is a wash or a line), drawn here by job; the accent's keys are the
 * default accent's, mauve, and `paletteFor` draws the person's choice into them (accent/).
 */

import { accentTokens, DEFAULT_ACCENT } from "./accent/index.ts";
import { deepen } from "./lib/oklch.ts";
import { RISTRETTO, RISTRETTO_NEUTRALS } from "./ristretto.ts";
import { ON_COLOUR, toneOf } from "./tones.ts";

/** Every colour the shell paints with; Light and Dark fill the same names. */
export interface Palette {
  /** Words: Ristretto's text. */
  text: string;
  /** Secondary words: Ristretto's sub, a grey of its own (TY, D838). */
  textMuted: string;
  /** What can't be used right now, or needn't be read: Ristretto's faint. */
  textDisabled: string;
  /** The bar's and the Dock's fills where glass isn't drawn: the window's ground, translucent. */
  menuBar: string;
  /** The hairline along the bar's foot and round a window (DE-2): it is what separates glass from windows. */
  menuBarEdge: string;
  dock: string;
  dockBorder: string;
  hover: string;
  /** Between rows: Ristretto's line. */
  separator: string;
  /** The Dock's running dot: the text (white by night). */
  dot: string;
  /** Overlays that hold words, opaque where glass isn't drawn (DE-4). */
  launcher: string;
  /** A window's own menu: solid, its card (VS-3). */
  menu: string;
  /** Every menu's edge: a 12 % hairline in both modes. */
  menuEdge: string;
  /** The on-screen display where glass isn't drawn. */
  osd: string;
  /** A battery at its last few percent: error's ink (CO-13). */
  batteryLow: string;
  /** The accent under white words: a switch, a tick, a lit menu row, a chosen pill or segment, a count (CO-2). */
  selection: string;
  /** A step deeper under the pointer, and another while held (D833): white only gains. */
  selectionHover: string;
  selectionPressed: string;
  /** The button that goes ahead: the accent under white (UI-8, D833). A default secondary's 2 px edge is it too. */
  primary: string;
  primaryHover: string;
  primaryPressed: string;
  /** The words on a primary button: white (CO-14). */
  onPrimary: string;
  /** The chosen row (CO-9, D834): a 20 % wash of the accent by day under the text, its deep tone by night under white. */
  selectionWash: string;
  /** Selected text (CO-9): a 30 % wash by day, the deep tone by night, while the field has the keyboard. */
  textSelection: string;
  /** Words on `selectionWash`: the text by day, white by night. */
  onSelection: string;
  /** Words and glyphs on the accent's fill: white. */
  onAccent: string;
  /** The keyboard's ring and only that (KB-2): lavender, 2 px outside a 2 px gap. */
  focusRing: string;
  /** An open bar item, the "…" row's open item, the taskbar's open button: a soft wash of the text, not a selection (CO-9). */
  openWash: string;
  /** A secondary button's fill: the text at 7 % by day, white at 12 % by night; its edge is `controlEdge`. */
  button: string;
  /** A secondary control's edge: 3:1 on the window, the sidebar and a card (CO-6). */
  controlEdge: string;
  /** A secondary control while it is held down: deeper than its hover (UI-4). */
  pressed: string;
  checkbox: string;
  /** Errors, and what destroys, as words and marks: red's ink (CO-7). */
  error: string;
  /** Red washed (CO-14): by day a 20 % wash under the text, by night red's deep tone under white. */
  errorWash: string;
  /** A destructive button: red under white (D833), a step deeper under the pointer and held. */
  danger: string;
  dangerHover: string;
  dangerPressed: string;
  /** Careful, soon, low: peach's ink. */
  warning: string;
  /** Peach washed, as `errorWash`. */
  warningWash: string;
  /** Words and glyphs on any wash of a colour (`errorWash`, `warningWash`, `agentWash`, `captureWash`): the text by day, white by night (CO-14). */
  onWash: string;
  /**
   * Find's matches in a document's text (CO-16, D855): by day a 40 % wash of yellow's Light tone under the text,
   * the current one its full Light tone; by night yellow's deep tone under white, the current one deeper.
   */
  findWash: string;
  findCurrent: string;
  /** Done, connected, on and well: green's ink ("Installed", "Saved"). Not the accent: done is not chosen. */
  success: string;
  /** A window or an agent asking (CO-15): pink's ink as words, its Light (Dark) tone as a mark. */
  attention: string;
  attentionMark: string;
  /** A link's words, underlined: blue's ink. */
  link: string;
  /** Lines and glyphs in the accent: a ring, progress, a sidebar's glyphs (CO-10). */
  accentInk: string;
  /** Flathub's seal behind a verified publisher's white check: blue's tile. Only for "verified by Flathub". */
  verified: string;
  /** Tiles and cards on Control Center's panel. */
  tile: string;
  /** A card under the pointer. */
  tileHover: string;
  /** A slider's empty track, and an off switch's circle. */
  track: string;
  /** The agents' mauve, fixed (CO-3, D836): a fill under white (the consent tile, a badge). */
  agent: string;
  /** Words and glyphs in the agents' mauve on a ground. */
  agentInk: string;
  /** The agents' mauve washed, as `errorWash`. */
  agentWash: string;
  /** The bar's pill while the screen is seen or recorded: red washed (D856). */
  captureWash: string;
  /** An app is using the microphone (D856): peach, as a dot (on Control Center's and Settings' rows). */
  microphone: string;
  /** The bar's microphone pill: peach washed, its glyph `onMicrophoneWash` (peach's ink by day, white by night). */
  microphoneWash: string;
  onMicrophoneWash: string;
}

/**
 * True black (AMOLED), Dark's steps: the ground every window and page paints, Ristretto's card and raised for
 * what sits on it, the text, and the hairlines that stand in for shadows, which have nothing to darken on black.
 * Every Dark ground in Dashi comes from these: the palette and surfaces, the panel look, GTK's colours, Terminal,
 * and the compositor's title bars (`titlebar.rs`, checked by a test).
 */
export const TRUE_BLACK = {
  ground: RISTRETTO_NEUTRALS.dark.window,
  lift: RISTRETTO_NEUTRALS.dark.card,
  raised: RISTRETTO_NEUTRALS.dark.raised,
  ink: RISTRETTO_NEUTRALS.dark.text,
  hairline: RISTRETTO_NEUTRALS.dark.line,
  edge: `${ON_COLOUR}1F`,
} as const;

/** A step of the pointer on a fill (D833). */
const STEP = 0.04;

/** The colours one mode paints with, drawn from Ristretto. */
function mochi(dark: boolean): Palette {
  const n = RISTRETTO_NEUTRALS[dark ? "dark" : "light"];
  const red = toneOf("red", dark);
  const peach = toneOf("peach", dark);
  const mauve = toneOf("mauve", dark);
  const pink = toneOf("pink", dark);
  const yellow = RISTRETTO.yellow;
  const onWash = mauve.onWash;
  const muted = (alpha: string): string => `${dark ? ON_COLOUR : n.text}${alpha}`;
  return {
    text: n.text,
    textMuted: n.sub,
    textDisabled: n.faint,
    menuBar: `${n.window}${dark ? "E6" : "C7"}`,
    menuBarEdge: dark ? TRUE_BLACK.edge : "#0000002B",
    dock: `${n.window}${dark ? "CC" : "99"}`,
    dockBorder: dark ? TRUE_BLACK.edge : `${ON_COLOUR}73`,
    hover: `${ON_COLOUR}${dark ? "1A" : "59"}`,
    separator: n.line,
    dot: n.text,
    launcher: dark ? n.card : n.window,
    menu: dark ? n.raised : n.card,
    menuEdge: dark ? TRUE_BLACK.edge : `${n.text}26`,
    osd: `${dark ? n.card : n.window}E6`,
    batteryLow: red.ink,
    ...accentTokens(DEFAULT_ACCENT, dark),
    onPrimary: ON_COLOUR,
    onSelection: onWash,
    onAccent: ON_COLOUR,
    focusRing: RISTRETTO.lavender[dark ? "dark" : "light"],
    openWash: muted("24"),
    button: dark ? `${ON_COLOUR}1F` : `${n.text}12`,
    controlEdge: dark ? `${n.text}66` : `${n.text}99`,
    pressed: dark ? `${ON_COLOUR}3D` : `${n.text}42`,
    checkbox: dark ? `${n.text}66` : `${n.text}99`,
    error: red.ink,
    errorWash: red.wash,
    danger: red.fill,
    dangerHover: deepen(red.fill, STEP),
    dangerPressed: deepen(red.fill, 2 * STEP),
    warning: peach.ink,
    warningWash: peach.wash,
    onWash,
    findWash: dark ? yellow.deep.words : `${yellow.light}66`,
    findCurrent: dark ? deepen(yellow.deep.words, 2 * STEP) : yellow.light,
    success: toneOf("green", dark).ink,
    attention: pink.ink,
    attentionMark: pink.mark,
    link: toneOf("blue", dark).ink,
    verified: toneOf("blue", dark).tile,
    tile: `${ON_COLOUR}${dark ? "17" : "B8"}`,
    tileHover: `${ON_COLOUR}${dark ? "29" : "E6"}`,
    track: dark ? `${ON_COLOUR}2E` : n.line,
    agent: mauve.fill,
    agentInk: mauve.ink,
    agentWash: mauve.wash,
    captureWash: red.wash,
    microphone: peach.mark,
    microphoneWash: peach.wash,
    onMicrophoneWash: dark ? ON_COLOUR : peach.ink,
  };
}

export const lightColors: Palette = mochi(false);

/**
 * True black: the ground is #000000, and what sits on it lifts by Ristretto's near-black steps, edged in white
 * hairlines. Words and glyphs on a colour are white on its deep tone (CO-14).
 */
export const darkColors: Palette = mochi(true);
