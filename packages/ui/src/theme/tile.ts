/**
 * The app icon's tile (design.html "Icons": IC-1, IC-6): Nyūhaku's milk glass by day and its smoke over true
 * black by night, the layers behind and round every glyph, back to front: the tile's shadow, outside it only; the solid
 * ground (`solid`, where the tile isn't laid over a blur); the deep milk; the soft part, blurred; the veil; the inner
 * shade; the lit rim and the hairline; then the glyph's contact shadow. Values only, from the Mochi set's engine
 * (`vision-v1/mochi/desk/src/nyuhaku/palette.js`, `MILK`), byte for byte: the shell's icon engine
 * (`shared/icons`) draws them, and H23 holds them as one of Frost's materials (DE-4). The face the glyph is reckoned
 * on is `RISTRETTO_GLASS.milk` and `.smoke`.
 */

import { RISTRETTO_GLASS } from "./ristretto.ts";

/** A colour at an alpha, as the tile lays it. */
export interface TileLayer {
  colour: string;
  alpha: number;
}

/** The tile in one mode. */
export interface TileGlassTone {
  /** The milk's dense layer, over what is behind (the solid ground, or the Dock's glass). */
  deep: TileLayer;
  /** Over the soft part, top to foot. */
  veil: { top: TileLayer; foot: TileLayer };
  /** The ground under the deep milk where the tile is opaque (the solid twin, NY-4). */
  solid: string;
  /** The lit rim's white, at the top, 45 % down and the foot. */
  rim: readonly [number, number, number];
  /** The hairline just inside the outline. */
  edge: TileLayer;
  /** The inner shade's black, inside the edge, most at the foot. */
  shade: number;
  /** What the glyph sits on: where its contrast is reckoned. */
  face: string;
  /** The tile's shadow, key then ambient: [σ, how far down, α] on the 1024 canvas. */
  shadow: readonly (readonly [number, number, number])[];
  /** The glyph's contact shadow's α (by day in its deepest tone, by night black). */
  contact: number;
}

export const TILE_GLASS = {
  light: {
    deep: { colour: "#FCFCFE", alpha: 0.6 },
    veil: { top: { colour: "#FFFFFF", alpha: 0.5 }, foot: { colour: "#F7F8FB", alpha: 0.36 } },
    solid: "#E8E9ED",
    rim: [0.95, 0.5, 0.28],
    edge: { colour: "#1D1D1F", alpha: 0.12 },
    shade: 0.07,
    face: RISTRETTO_GLASS.milk,
    shadow: [
      [11, 11, 0.14],
      [45, 32, 0.1],
    ],
    contact: 0.26,
  },
  dark: {
    deep: { colour: "#212125", alpha: 0.86 },
    veil: { top: { colour: "#4C4C55", alpha: 0.22 }, foot: { colour: "#0E0E11", alpha: 0.24 } },
    solid: "#000000",
    rim: [0.42, 0.14, 0.06],
    edge: { colour: "#000000", alpha: 0.6 },
    shade: 0.3,
    face: RISTRETTO_GLASS.smoke,
    shadow: [
      [11, 11, 0.5],
      [45, 32, 0.4],
    ],
    contact: 0.5,
  },
  /** The soft part's blur (σ on the 1024 canvas). */
  softBlur: 9,
} as const satisfies { light: TileGlassTone; dark: TileGlassTone; softBlur: number };

/**
 * The icons v2 tile's edge by night (design.html IC2-8; decisions.md D1500 to D1503): one even line, exactly
 * `devicePx` device pixels wide at every scale, just inside the squircle and cut to it, white at `alpha` (22 %, the
 * clear hairline, D1510). A seam, not light: no gradient along it, no glow. Light has none; the black and espresso
 * tiles (Terminal, Welcome, Install Dashi, OpenCode) keep their shape on true black and on the Dock's dark glass by it.
 */
export const ICON_EDGE = {
  dark: { colour: "#FFFFFF", alpha: 0.22 },
  devicePx: 1,
} as const;
