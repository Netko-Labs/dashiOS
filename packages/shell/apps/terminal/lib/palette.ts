/**
 * The Terminal's colors: its ground and ink, and the 16 ANSI colors programs
 * name (`ls --color`, prompts, `git diff`): Ristretto's sixteen
 * (`RISTRETTO_TERMINAL`, D854), the ground white by day and true black by
 * night, the ink Ristretto's text, the cursor rosewater. dashi-term resolves
 * programs' colors through them (the `colors` message); a program can still
 * set its own (OSC 4, 10, 11), and the view draws whatever ground and ink the
 * engine reports. docs/design.html, "Terminal colours", lists them.
 *
 * By day 0 to 7 are the inks (a program's words hold 4.5:1; 7 is a light grey
 * kept for backgrounds, as is bright 15) and 8 to 15 the Light tones walked
 * to 3:1; by night 0 to 7 are the Dark tones (0, black, holds 4.47:1 on
 * black) and the bright eight a step lighter.
 */

import { hexToOklch, oklchToHex, TERMINAL, type TerminalColors } from "@dashios/ui";

/** The colours one appearance draws with (@dashios/ui's TERMINAL set). */
export type TerminalPalette = TerminalColors;

export const ANSI_NAMES = [
  "black",
  "red",
  "green",
  "yellow",
  "blue",
  "magenta",
  "cyan",
  "white",
  "bright black",
  "bright red",
  "bright green",
  "bright yellow",
  "bright blue",
  "bright magenta",
  "bright cyan",
  "bright white",
] as const;

export const LIGHT_TERMINAL: TerminalPalette = TERMINAL.light;

/** Dark is true black: the window's ground and Ristretto's text. */
export const DARK_TERMINAL: TerminalPalette = TERMINAL.dark;

export function terminalPalette(dark: boolean): TerminalPalette {
  return dark ? DARK_TERMINAL : LIGHT_TERMINAL;
}

/** The ANSI colors that sit on the ground's own side, so text in them isn't held to AA. */
export function groundSide(dark: boolean): readonly number[] {
  return dark ? [0] : [7, 15];
}

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG's contrast ratio between two `#rrggbb` colors, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/** What a program's words hold on a cell background of its own: CO-6's words. */
export const LEGIBLE = 4.5;

const HEX = /^#[0-9a-f]{6}$/i;
const STEP = 0.02;
const legible = new Map<string, string>();

/** `fg` walked in OKLCH lightness by `step` until it holds `least` on `bg`, or can go no further. */
function walked(fg: string, bg: string, least: number, step: number): string {
  const start = hexToOklch(fg);
  let hex = fg;
  for (let L = start.L + step; contrast(hex, bg) < least && L >= 0 && L <= 1; L += step) hex = oklchToHex({ ...start, L });
  return hex;
}

/**
 * A program's text on a cell background the program set (ls's setuid files, 37;41: day white on red, 2.4:1), walked
 * in OKLCH lightness, its hue and chroma kept, until it holds 4.5:1, as a terminal's minimum contrast does: the
 * smaller move of the two ways that reach it, else the way that comes nearest (decisions.md D1066). Text on the
 * ground keeps the palette's own colours, which the palette measures (groundSide).
 */
export function legibleOn(fg: string, bg: string, least = LEGIBLE): string {
  if (!HEX.test(fg) || !HEX.test(bg) || contrast(fg, bg) >= least) return fg;
  const key = `${fg}|${bg}|${least}`;
  const known = legible.get(key);
  if (known) return known;
  const ways = [walked(fg, bg, least, STEP), walked(fg, bg, least, -STEP)];
  const from = hexToOklch(fg).L;
  const reaching = ways.filter((way) => contrast(way, bg) >= least).sort((a, b) => Math.abs(hexToOklch(a).L - from) - Math.abs(hexToOklch(b).L - from));
  const best = reaching[0] ?? ways.sort((a, b) => contrast(b, bg) - contrast(a, bg))[0] ?? fg;
  legible.set(key, best);
  return best;
}
