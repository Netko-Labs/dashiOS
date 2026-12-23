/**
 * The sky, as every weather Dashi shows says it: a WMO weather code's glyph and word, and the glyphs themselves (the
 * inks' set: a 16-point grid, 1.5 strokes, round caps). One copy for the shell's widgets and the login screen's cards.
 */

export const SKY_PATHS = {
  sun: '<circle cx="8" cy="8" r="3.2"/><path d="M8 1.2v1.6M8 13.2v1.6M1.2 8h1.6M13.2 8h1.6M3.2 3.2l1.1 1.1M11.7 11.7l1.1 1.1M3.2 12.8l1.1-1.1M11.7 4.3l1.1-1.1"/>',
  cloud: '<path d="M4.6 12.5h6.9a2.9 2.9 0 0 0 .3-5.8 4 4 0 0 0-7.6 1A2.4 2.4 0 0 0 4.6 12.5z"/>',
  partly:
    '<path d="M6.2 3.6a2.6 2.6 0 0 1 3.9 1.6M4 2.4l.6.7M7.6 1v1M1.6 5.3h1"/><path d="M5.2 13.5h6.2a2.6 2.6 0 0 0 .3-5.2 3.6 3.6 0 0 0-6.8.9 2.2 2.2 0 0 0 .3 4.3z"/>',
  rain: '<path d="M4.6 9.8h6.9a2.6 2.6 0 0 0 .3-5.2 4 4 0 0 0-7.6 1A2.2 2.2 0 0 0 4.6 9.8z"/><path d="M5.5 12l-.7 1.8M8.3 12l-.7 1.8M11.1 12l-.7 1.8"/>',
  snow: '<path d="M4.6 9.8h6.9a2.6 2.6 0 0 0 .3-5.2 4 4 0 0 0-7.6 1A2.2 2.2 0 0 0 4.6 9.8z"/><path d="M5.5 12.6h.01M8.3 13.4h.01M11.1 12.6h.01" stroke-width="2"/>',
  storm: '<path d="M4.6 9.3h6.9a2.6 2.6 0 0 0 .3-5.2 4 4 0 0 0-7.6 1A2.2 2.2 0 0 0 4.6 9.3z"/><path d="M8.6 10.2 7 12.6h2.2l-1.4 2.2"/>',
  fog: '<path d="M2.5 6.5h11M3.5 9.5h9M2.5 12.5h11"/>',
} as const;

export type SkyGlyph = keyof typeof SKY_PATHS;

/** This computer, as the battery's card shows it. */
export const LAPTOP_PATH = '<rect x="3" y="3.5" width="10" height="7" rx="1.2"/><path d="M1.5 12.5h13"/>';

/** A glyph of the set as a whole `<svg>`, a mask for `Svg`'s `color`. */
export const inkGlyph = (path: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="#000" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;

/** The glyph and word for a WMO weather code. */
export function skyOf(code: number): { glyph: SkyGlyph; words: string } {
  if (code === 0) return { glyph: "sun", words: "Clear" };
  if (code <= 2) return { glyph: "partly", words: "Partly cloudy" };
  if (code === 3) return { glyph: "cloud", words: "Cloudy" };
  if (code === 45 || code === 48) return { glyph: "fog", words: "Fog" };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { glyph: "snow", words: "Snow" };
  if (code >= 95) return { glyph: "storm", words: "Thunder" };
  return { glyph: "rain", words: "Rain" };
}
