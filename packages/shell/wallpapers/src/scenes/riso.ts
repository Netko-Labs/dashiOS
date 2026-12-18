/**
 * Riso (design.html, Wallpapers; decisions.md D847): a riso print of sweets, flat shapes in inks that overprint (each
 * a filter on the paper, so two crossing make a third), with grain, misregistration and a ragged edge; by night the
 * same print under a UV lamp, each ink glowing in its own hue on black. Anchored to the frame's corners in units of
 * its short side, so it re-flows to any screen. Ported from the Mochi set's `walls/src/scenes/riso.js` (in Ristretto).
 */

import type { Lin } from "../colour.ts";
import { bloom } from "../image.ts";
import { clamp, fbm2, perlin2, smooth, value2 } from "../noise.ts";
import { inkOf, type Pixel, parseInput } from "../scene.ts";
import { type Layer, layers } from "./riso-layers.ts";

interface Printed extends Layer {
  colour: Lin;
}

interface RisoState {
  unit: number;
  dark: boolean;
  layers: Printed[];
}

/** How much of one layer's ink lands at (u, v): its edge roughened, mottled, screened by the grain. */
function density(l: Printed, u: number, v: number): number {
  const lu = u - l.reg[0];
  const lv = v - l.reg[1];
  const rough = 0.006 * fbm2(lu * 22, lv * 22, 3, l.seed) + 0.0025 * perlin2(lu * 90, lv * 90, l.seed + 1);
  const d = l.sd(lu, lv) + rough;
  if (d > 0.01) return 0;
  const cover = 1 - smooth(-0.004, 0.004, d);
  if (cover <= 0) return 0;
  const mottle = 0.5 + 0.5 * fbm2(lu * 2.6, lv * 2.6, 4, l.seed + 2);
  const grain = 0.62 * value2(lu * 70, lv * 70, l.seed + 3) + 0.38 * value2(lu * 165, lv * 165, l.seed + 4);
  const t = l.tint(lu, lv) * (0.97 - 0.12 * mottle) - 0.03 * (0.5 + 0.5 * Math.sin(lv * 120 + 3 * perlin2(lu * 0.5, lv * 2, l.seed)));
  return clamp(smooth(grain - 0.2, grain + 0.2, t * 1.18 - 0.09) * 0.97) * cover;
}

function pixel(st: RisoState, x: number, y: number, out: Float64Array): void {
  const u = x / st.unit;
  const v = y / st.unit;
  let r = 1;
  let g = 1;
  let b = 1;
  let uncovered = 1;
  for (const l of st.layers) {
    const dens = density(l, u, v);
    if (dens <= 0) continue;
    r *= l.colour[0] ** dens;
    g *= l.colour[1] ** dens;
    b *= l.colour[2] ** dens;
    uncovered *= 1 - dens;
  }
  if (st.dark) {
    const lit = (1 - uncovered) * 1.05;
    out[0] = r * lit;
    out[1] = g * lit;
    out[2] = b * lit;
    return;
  }
  const fibre = 0.012 * fbm2(u * 50, v * 8, 3, 5) + 0.008 * (value2(u * 400, v * 400, 6) - 0.5);
  out[0] = (0.955 + fibre) * r;
  out[1] = (0.945 + fibre) * g;
  out[2] = (0.925 + fibre) * b;
}

export function prepare(raw: Record<string, unknown>): Pixel {
  const input = parseInput(raw);
  const unit = Math.min(input.width, input.height) / 10;
  const printed = layers(input.width / unit, input.height / unit).map((l) => ({ ...l, colour: inkOf(input, l.ink).dark }));
  const st: RisoState = { unit, dark: input.look === "dark", layers: printed };
  return (x, y, out) => pixel(st, x, y, out);
}

/** After the pass, by night: the fluorescent inks glow at their edges, only their bright part, in its own hue, tight. */
export function finish(img: Float32Array, width: number, height: number, dark: boolean): void {
  if (!dark) return;
  const short = Math.min(width, height);
  bloom(img, width, height, 0.55, [
    [short * 0.0029, 0.32],
    [short * 0.0088, 0.08],
  ]);
}
