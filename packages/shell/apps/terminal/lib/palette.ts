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

import { TERMINAL, type TerminalColors } from "@dashi/ui";

/** The colours one appearance draws with (@dashi/ui's TERMINAL set). */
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
