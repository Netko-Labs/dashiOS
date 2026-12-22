/**
 * Colour for the renderer: linear light, sRGB and OKLab/OKLCH, and the inks the scenes paint, taken from
 * Ristretto (`@dashios/ui`'s `RISTRETTO`, design.html CO-1): a scene names a colour, and gets that colour's Dark tone
 * in linear sRGB, or the same hue at another lightness. Nothing here runs per pixel but `toSrgb`.
 */

import { hexToOklch, RISTRETTO, type RistrettoName } from "@dashios/ui";
import { clamp } from "./noise.ts";

/** A colour in linear sRGB, each channel 0..1. */
export type Lin = [number, number, number];

/** OKLab to linear sRGB (unclipped). */
export function oklabLin(L: number, a: number, b: number): Lin {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const inGamut = (v: Lin): boolean => v.every((x) => x >= -1e-4 && x <= 1.0001);

/** OKLCH (hue in degrees) to linear sRGB, its chroma lowered until it fits the gamut (hue and lightness kept). */
export function oklch(L: number, C: number, h: number): Lin {
  const hr = (h * Math.PI) / 180;
  for (let c = C; c >= 0; c -= 0.002) {
    const v = oklabLin(L, c * Math.cos(hr), c * Math.sin(hr));
    if (inGamut(v)) return [clamp(v[0]), clamp(v[1]), clamp(v[2])];
  }
  const grey = oklabLin(L, 0, 0);
  return [clamp(grey[0]), clamp(grey[1]), clamp(grey[2])];
}

/** A colour's Dark tone (the tone the scenes paint) as [L, C, h], from its hex in Ristretto. */
export function tone(name: RistrettoName): Lin {
  const { L, C, H } = hexToOklch(RISTRETTO[name].dark);
  return [L, C, H];
}

/** A colour's Dark tone in linear sRGB. */
export function ink(name: RistrettoName): Lin {
  const [L, C, h] = tone(name);
  return oklch(L, C, h);
}

/** The same hue at another lightness and chroma scale (a pastel, a deeper step), still the palette's hue. */
export function shade(name: RistrettoName, L: number, chromaScale = 1): Lin {
  const [, C, h] = tone(name);
  return oklch(L, C * chromaScale, h);
}
