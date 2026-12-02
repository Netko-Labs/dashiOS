/**
 * The squircle (IC-1, |x/448|⁴ + |y/448|⁴ = 1 on 1024) as a picture of its own, in `currentColor`, filling the box it
 * is drawn in, as a tile fills an icon's: where a tile stands without an icon (a letter while the icon downloads, a
 * terminal tool in the Store), so it is the same shape as the icons beside it (RA-1: an app icon has no radius).
 */

import { squircle } from "./lib/shapes.ts";

/** Enough points that the curve reads as one at any tile's size, and few enough that the tree stays small. */
const STEPS = 120;

export const SQUIRCLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="64 64 896 896"><path d="${squircle(512, 512, 448, STEPS)}" fill="currentColor"/></svg>`;
