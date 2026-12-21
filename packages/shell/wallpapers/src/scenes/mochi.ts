/**
 * Mochi (design.html, Wallpapers; decisions.md D847), Dashi's default: daifuku in Dashi's squircle. Each sweet is a
 * soft cushion whose plan is the icon tile's own curve (|x|⁴ + |z|⁴ = a⁴), its skin milky rice cake, a filling of one
 * colour inside that shows through the thin top and fades to a milk rim: a milk-glass tile with its colour in it, as
 * the icons are. Ray marched; the camera frames the group to the screen's aspect, so the same scene re-composes for
 * 16:10, 16:9 and portrait. Ported from the Mochi set's `walls/src/scenes/mochi.js` (vision20, in Ristretto).
 */

import type { RistrettoName } from "@dashios/ui";
import { bloom } from "../image.ts";
import { clamp, smooth } from "../noise.ts";
import { inkOf, type Pixel, parseInput, type SceneInput } from "../scene.ts";
import { hit, type MochiState, march, norm, type Sweet, sdf, type Vec } from "./mochi-sdf.ts";
import { shadeFloor, shadeSweet } from "./mochi-shade.ts";

/** Its colours, sweet by sweet: no warm colour (WP-2). */
export const MOCHI_INKS: readonly RistrettoName[] = ["pink", "sapphire", "mauve", "blue", "teal", "lavender", "maroon"];

/**
 * The sweets [x, z, half-width, yaw], laid on the table a little apart, placed by where they fall on the screen: the
 * group along the right edge (under the widgets, beside the windows), one small sweet in the bottom-left corner; the
 * lock's clock (the top middle) and its foot stay clear (positions solved through the camera).
 */
const PLACES: readonly (readonly [number, number, number, number])[] = [
  [3.07, -0.81, 1.42, 0.22],
  [2.56, -3.66, 0.88, -0.3],
  [5.67, 2.84, 0.95, 0.5],
  [5.85, -0.48, 0.78, -0.2],
  [0.19, -1.89, 0.56, 0.1],
  [-5.24, -1.87, 0.55, 0.6],
  [4.38, -3.42, 0.48, 0.35],
];

function sweets(input: SceneInput): Sweet[] {
  return PLACES.map(([x, z, a, yaw], i) => {
    const inks = inkOf(input, MOCHI_INKS[i] as string);
    return { x, z, a, c: a * 0.56, cs: Math.cos(yaw), sn: Math.sin(yaw), fd: inks.dark, fl: inks.pastel };
  });
}

/** The camera: high in front of the group, looking down at about 50°, framed to the screen's aspect. */
function camera(width: number, height: number): Pick<MochiState, "eye" | "fw" | "rt" | "up" | "fovY" | "aspect"> {
  const aspect = width / height;
  const portrait = aspect < 1;
  const at: Vec = portrait ? [2.6, 0.2, 2.9] : [-0.2, 0.25, 0.3];
  const dist = portrait ? 18.5 : 14.4;
  const el = (49 * Math.PI) / 180;
  const az = (-12 * Math.PI) / 180;
  const eye: Vec = [at[0] + dist * Math.cos(el) * Math.sin(az), at[1] + dist * Math.sin(el), at[2] - dist * Math.cos(el) * Math.cos(az)];
  const fw = norm([at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]]);
  const rt = norm([fw[2], 0, -fw[0]]);
  const up: Vec = [fw[1] * rt[2] - fw[2] * rt[1], fw[2] * rt[0] - fw[0] * rt[2], fw[0] * rt[1] - fw[1] * rt[0]];
  return { eye, fw, rt, up, fovY: Math.tan(((portrait ? 44 : 30) * Math.PI) / 360), aspect };
}

function pixel(st: MochiState, x: number, y: number, out: Float64Array): void {
  const sx = ((x / st.width) * 2 - 1) * st.fovY * st.aspect;
  const sy = (1 - (y / st.height) * 2) * st.fovY;
  const d = norm([st.fw[0] + st.rt[0] * sx + st.up[0] * sy, st.fw[1] + st.rt[1] * sx + st.up[1] * sy, st.fw[2] + st.rt[2] * sx + st.up[2] * sy]);
  const [ox, oy, oz] = st.eye;
  const tFloor = d[1] < 0 ? -oy / d[1] : 1e9;
  const t = march(st, st.eye, d, Math.min(tFloor, 60));
  if (t > 0) {
    const p: Vec = [ox + d[0] * t, oy + d[1] * t, oz + d[2] * t];
    sdf(st, p[0], p[1], p[2]);
    shadeSweet(st, st.sweets[hit] as Sweet, p, d, out);
  } else if (tFloor < 1e8) shadeFloor(st, ox + d[0] * tFloor, oz + d[2] * tFloor, d, out);
  else out.fill(st.dark ? 0 : 0.94);
  if (st.dark) return;
  // the sweep: the floor fades into the backdrop with distance, milk with the faintest lilac high up
  const f = smooth(14, 40, t > 0 ? t : tFloor);
  const high = clamp(sy * 2 + 0.3);
  const backdrop = [0.945 - 0.03 * high, 0.925 - 0.025 * high, 0.905 + 0.03 * high];
  for (let c = 0; c < 3; c++) out[c] = (out[c] as number) + ((backdrop[c] as number) - (out[c] as number)) * f;
}

export function prepare(raw: Record<string, unknown>): Pixel {
  const input = parseInput(raw);
  const st: MochiState = {
    sweets: sweets(input),
    width: input.width,
    height: input.height,
    dark: input.look === "dark",
    ...camera(input.width, input.height),
    key: norm([-0.35, 1, 0.45]),
    box: { x: 1.4, y: 9, z: 2.8, b: 3.2 },
  };
  return (x, y, out) => pixel(st, x, y, out);
}

/** A shoulder that keeps the hue: a bright colour is scaled, never clipped to white. */
const shoulder = (v: number): number => (v < 0.85 ? v : 0.85 + 0.15 * (1 - Math.exp(-(v - 0.85) / 0.15)));

/** After the pass: by night the fillings' glow, and dim light leaning cool (a dim pink is plum, never maroon); then the shoulder. */
export function finish(img: Float32Array, width: number, height: number, dark: boolean): void {
  if (dark) {
    const short = Math.min(width, height);
    bloom(img, width, height, 0.6, [
      [short * 0.004, 0.22],
      [short * 0.014, 0.08],
    ]);
    for (let i = 0; i < img.length; i += 3) {
      const r = img[i] as number;
      const b = img[i + 2] as number;
      const cool = 1 - smooth(0.04, 0.32, Math.max(r, img[i + 1] as number, b));
      if (cool <= 0 || r <= b) continue;
      const lean = (r - b) * 0.5 * cool;
      img[i] = r - lean * 0.7;
      img[i + 2] = b + lean * 0.5;
    }
  }
  for (let i = 0; i < img.length; i += 3) {
    const m = Math.max(img[i] as number, img[i + 1] as number, img[i + 2] as number);
    if (m <= 0.85) continue;
    const k = shoulder(m) / m;
    for (let c = 0; c < 3; c++) img[i + c] = (img[i + c] as number) * k;
  }
}
