/**
 * An icon's colours, walked from Ristretto's two tones of the colour its file names (the Mochi set's
 * `desk/src/nyuhaku/palette.js` and `lit.js`, Ristretto's "gentle" gradient): the glyph's top, middle and foot, its
 * soft part and the shade its contact shadow takes by day; a spark's (a named colour, or the tile's own hue stepped
 * until it holds 3.3:1 on the glyph: Terminal's cursor); and Hotaru's light (IC-5), the glyph's hue.
 */

import { contrastRatio, hexToOklch, maxChroma, oklchToHex, RISTRETTO, type RistrettoName, TILE_GLASS } from "@dashi/ui";

export type IconMode = "light" | "dark";

/** A tone in OKLCH. */
interface Lch {
  L: number;
  C: number;
  H: number;
}

/** The glyph's paints. */
export interface GlyphTones {
  top: string;
  mid: string;
  bottom: string;
  soft: string;
  /** Its contact shadow's colour by day (its deepest tone; amber for a yellow, never olive). */
  shade: string;
}

const hex = (L: number, C: number, H: number): string => oklchToHex({ L, C: Math.max(0, C), H: ((H % 360) + 360) % 360 });
const toneOf = (name: RistrettoName, mode: IconMode): Lch => hexToOklch(RISTRETTO[name][mode]);
const isGrey = (name: RistrettoName): boolean => name === "overlay";

/** Ristretto's gradient ("gentle"): [ΔL, ×C, ΔH] at the top and the foot, around the colour (the middle). */
const GENTLE: Readonly<Record<IconMode, { top: readonly [number, number, number]; foot: readonly [number, number, number] }>> = {
  light: { top: [0.035, 0.97, -3], foot: [-0.05, 1.04, 4] },
  dark: { top: [0.05, 0.93, -3], foot: [-0.065, 1.05, 4] },
};

/** A yellow: its foot deepens towards amber (its hue turned back), never green. */
const isYellow = (H: number): boolean => H > 74 && H < 116;

/** One stop of the gradient: lightness moved, chroma at most what that lightness holds, hue turned. */
function stop({ L, C, H }: Lch, [dl, k, dh]: readonly [number, number, number], grey: boolean): string {
  const h = isYellow(H) && dh > 0 ? H - dh * 2 : H + dh;
  return hex(L + dl, grey ? C : Math.min(C * k, maxChroma(L + dl, ((h % 360) + 360) % 360) + 0.0001), h);
}

/** The glyph's colours in `mode`, from the colour its file names. */
export function glyphTones(name: RistrettoName, mode: IconMode): GlyphTones {
  const t = toneOf(name, mode);
  const grey = isGrey(name);
  const S = GENTLE[mode];
  return {
    top: stop(t, S.top, grey),
    mid: hex(t.L, t.C, t.H),
    bottom: stop(t, S.foot, grey),
    soft: hex(t.L - 0.02, grey ? t.C : Math.min(0.3, t.C * 1.25), t.H),
    shade: hex(t.L - 0.17, Math.min(t.C, 0.14), isYellow(t.H) ? t.H - 12 : t.H + 4),
  };
}

/** A spark's colours: a named colour gently graded, or "own" (the cursor: the glyph's hue stepped to 3.3:1 on it). */
export function sparkTones(spark: RistrettoName | "own", tile: RistrettoName, mode: IconMode): GlyphTones {
  if (spark !== "own") {
    const t = toneOf(spark, mode);
    const S = GENTLE[mode];
    const soft = hex(t.L, Math.min(0.3, t.C * 1.2), t.H);
    return { top: stop(t, S.top, false), mid: hex(t.L, t.C, t.H), bottom: stop(t, S.foot, false), soft, shade: soft };
  }
  const glyph = glyphTones(tile, mode);
  const o = hexToOklch(glyph.mid);
  const direction = o.L > 0.62 ? -1 : 1;
  const worst = (l: number): number => {
    const tone = hex(l, o.C * 0.5, o.H);
    return Math.min(contrastRatio(tone, glyph.top), contrastRatio(tone, glyph.bottom));
  };
  let L = o.L;
  while (worst(L) < 3.3 && L > 0.06 && L < 0.98) L += direction * 0.005;
  const c = Math.min(o.C * 0.5, 0.08);
  const at = hex(L, c, o.H);
  return { top: hex(L + 0.01 * -direction, c, o.H), mid: at, bottom: at, soft: at, shade: at };
}

/** Hotaru's light in one mode (IC-5): the reflection's tone, [L, ×C, the most chroma]. */
const LIGHT_TONE: Readonly<Record<IconMode, readonly [number, number, number]>> = {
  light: [0.62, 1.35, 0.26],
  dark: [0.76, 1.25, 0.3],
};

/**
 * The colour the milk round a running glyph catches: the glyph's own hue (a grey glyph with a spark, its spark's),
 * lighter and fuller by night; a glyph with no hue of its own, a cool grey.
 */
export function lightTone(tile: RistrettoName, spark: RistrettoName | "own" | undefined, mode: IconMode): { colour: string; neutral: boolean } {
  let o = hexToOklch(glyphTones(tile, mode).mid);
  if (o.C < 0.03 && spark !== undefined && spark !== "own") o = hexToOklch(sparkTones(spark, tile, mode).mid);
  if (o.C < 0.03) return { colour: TILE_GLASS[mode].greyLight, neutral: true };
  const [l, k, most] = LIGHT_TONE[mode];
  return { colour: hex(l, Math.min(o.C * k, most), o.H), neutral: false };
}
