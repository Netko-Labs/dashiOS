/**
 * What a surface names to the glass floor (design.html GL-5, DE-4; decisions.md D799, D1003): the colours it shows on
 * glass, as words (4.5:1) or as marks (3:1), and whether they sit on a fill laid inside the glass (a tile, a card of
 * rows) rather than on the glass itself, turned into the one ink the compositor's floor holds for that surface
 * (`glass-style`'s `floors`). The floor raises the tint until words of that ink keep the floor's ratio over the
 * backdrop, so a ground the ink allows is one on which every named colour keeps its own ratio, on its fill or not.
 *
 * The fill is white at `GLASS.fill` laid over the glass in sRGB, as the Metal host draws it: by night it lightens the
 * ground under a tile's words, so they need darker glass than the same words on the glass (Control Center's "Off",
 * 4.36:1 over Mochi's glow before, WP-2). A need no ground can meet (a pale colour's Light tone by day) is left out:
 * it would only turn the glass solid for nothing. Pure.
 */

import { parseHex } from "./contrast.ts";
import { GLASS } from "./glass.ts";
import { RISTRETTO, RISTRETTO_NEUTRALS, type RistrettoName } from "./ristretto.ts";

/** One colour a surface shows on glass. */
export interface FloorNeed {
  /** A Ristretto colour, or the sub: Ristretto's secondary words, every surface's weakest (GL-1). */
  colour: RistrettoName | "sub";
  /** Words keep 4.5:1 (by day the colour's ink, by night its Dark tone); a mark 3:1 (its Light tone, its Dark tone). */
  as: "words" | "mark";
  /** On the glass's fill (a tile, a card's row), not on the glass itself. */
  onFill?: boolean;
}

/** The floor as the compositor takes it: words of `ink` keep `ratio` over the backdrop. */
export interface Floor {
  ink: string;
  ratio: number;
}

/** What every surface's floor holds without naming anything: the sub as words, on the glass (GL-1, D838). */
export const PLAIN_NEED: FloorNeed = { colour: "sub", as: "words" };

const linear = (s: number): number => (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4);
const encoded = (l: number): number => (l <= 0.0031308 ? 12.92 * l : 1.055 * l ** (1 / 2.4) - 0.055);

/** WCAG's luminance of a colour. */
function luminanceOf(hex: string): number {
  const parsed = parseHex(hex);
  if (!parsed) throw new Error(`not a colour: ${hex}`);
  const [r, g, b] = parsed.rgb.map((c) => linear(c / 255)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The colour a need draws in `dark`. */
function inkOf(need: FloorNeed, dark: boolean): string {
  if (need.colour === "sub") return RISTRETTO_NEUTRALS[dark ? "dark" : "light"].sub;
  const colour = RISTRETTO[need.colour];
  if (need.as === "mark") return dark ? colour.dark : colour.light;
  return colour.ink[dark ? "dark" : "light"];
}

/** The ratio a need keeps, the floor's margin over it (GLASS.floor). */
const ratioOf = (need: FloorNeed): number => (need.as === "mark" ? GLASS.floor.glyphs : GLASS.floor.ratio) + GLASS.floor.margin;

/** The ratio the floor is sent with: words' and its margin. */
export const FLOOR_RATIO = GLASS.floor.ratio + GLASS.floor.margin;

/**
 * The glass's luminance this need allows: by day the least (dark words want a light ground), by night the most
 * (light words want a dark one), the glass's grey taken under the fill; null when no ground meets it.
 */
function bound(need: FloorNeed, dark: boolean): number | null {
  const ink = luminanceOf(inkOf(need, dark));
  const ratio = ratioOf(need);
  const ground = dark ? (ink + 0.05) / ratio - 0.05 : ratio * (ink + 0.05) - 0.05;
  if (ground < 0 || ground > 1) return null;
  if (!need.onFill) return ground;
  // White at the fill's α over a grey glass `v` (sRGB): v (1 − a) + a. Solve for the glass under the bound.
  const a = GLASS.fill[dark ? "dark" : "light"];
  const v = (encoded(ground) - a) / (1 - a);
  if (v < 0) return dark ? null : 0;
  return linear(Math.min(1, v));
}

/** A grey of luminance `l`, as `#rrggbb`. */
function grey(l: number): string {
  const byte = Math.round(Math.min(1, Math.max(0, encoded(Math.min(1, Math.max(0, l))))) * 255);
  const hex = byte.toString(16).padStart(2, "0").toUpperCase();
  return `#${hex}${hex}${hex}`;
}

/**
 * The floor that holds every need of a surface in `dark` (the plain need always among them): the ink whose words, at
 * the floor's ratio, ask the ground every need asks. Null when the needs ask no more than the plain floor does.
 */
export function floorFor(needs: readonly FloorNeed[], dark: boolean): Floor | null {
  const bounds = [PLAIN_NEED, ...needs].map((need) => bound(need, dark)).filter((each): each is number => each !== null);
  const plain = bound(PLAIN_NEED, dark);
  if (plain === null || bounds.length === 0) return null;
  // By day the hardest is the lightest ground asked for; by night the darkest.
  const hardest = dark ? Math.min(...bounds) : Math.max(...bounds);
  if (hardest === plain) return null;
  const ink = dark ? (hardest + 0.05) * FLOOR_RATIO - 0.05 : (hardest + 0.05) / FLOOR_RATIO - 0.05;
  return { ink: grey(ink), ratio: FLOOR_RATIO };
}
