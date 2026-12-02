/**
 * The measure (design.html IC-8; `vision-v1/others/src/measure.py`, the designers' test): another maker's icon read
 * from its pixels, its shape and size, so it can sit on Dashi's milk at the globe's mass or, a picture with art to its
 * edges, be cut to the squircle as it is. ImageMagick (which the dashi package requires) gives its pixels at 64 × 64;
 * `shapeOf` is pure. What it gives, from its alpha (opaque from 0.1):
 *   box      the opaque box, as shares of the canvas
 *   cls      picture (art to the edges) · square (a plate) · disc · free (anything else), by the designers' test
 *   scale    the box's long side as a share of the tile's, so the opaque area is the globe's (0.56 to 0.74; a disc 0.68)
 *   glow     its edge's colour (#RRGGBB) when that is a colour, for its lamp (AN-2); null for a neutral one
 */

import { hexToOklch } from "@dashi/ui";

/** The pixels are read at this side. */
export const MEASURE_SIDE = 64;

export interface IconShapeMeasure {
  box: readonly [number, number, number, number];
  cls: "picture" | "square" | "disc" | "free";
  scale: number;
  glow: string | null;
}

/** The globe's mass: a disc 0.68 of the tile's side (Nyūhaku's Browser). */
const GLOBE = (Math.PI / 4) * 0.68 ** 2;
const SCALE = { min: 0.56, max: 0.74, disc: 0.68 } as const;
/** The test (the designers' README, "The test"). */
const TEST = { pictureCover: 0.9, pictureCorner: 0.85, squareAspect: 0.92, squareFill: 0.88, squareCorner: 0.6, discAspect: 0.92, discIou: 0.92, solid: 0.96 };

/** The mean alpha of an s × s patch at (x, y), clipped to the canvas. */
function patch(alpha: (x: number, y: number) => number, N: number, x0: number, y0: number, s: number): number {
  const side = Math.max(2, Math.floor(s));
  let sum = 0;
  let count = 0;
  for (let y = Math.floor(y0); y < Math.floor(y0) + side; y++) {
    for (let x = Math.floor(x0); x < Math.floor(x0) + side; x++) {
      if (x < 0 || y < 0 || x >= N || y >= N) continue;
      sum += alpha(x, y);
      count++;
    }
  }
  return count ? sum / count : 0;
}

/** How well the shape inside its box matches the disc (an ellipse) inscribed in it: intersection over union. */
function discMatch(alpha: (x: number, y: number) => number, [x0, y0, x1, y1]: readonly number[]): number {
  const cx = ((x0 ?? 0) + (x1 ?? 0)) / 2;
  const cy = ((y0 ?? 0) + (y1 ?? 0)) / 2;
  const rx = ((x1 ?? 0) - (x0 ?? 0)) / 2;
  const ry = ((y1 ?? 0) - (y0 ?? 0)) / 2;
  let inter = 0;
  let union = 0;
  for (let y = y0 ?? 0; y < (y1 ?? 0); y++) {
    for (let x = x0 ?? 0; x < (x1 ?? 0); x++) {
      const inside = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1 ? 1 : 0;
      const a = alpha(x, y);
      inter += Math.min(a, inside);
      union += Math.max(a, inside);
    }
  }
  return union ? inter / union : 0;
}

/** The mean colour of the opaque pixels on the shape's outline (its plate's edge), as #RRGGBB. */
function edgeColour(rgba: Uint8Array, N: number, alpha: (x: number, y: number) => number, [x0, y0, x1, y1]: readonly number[]): string {
  const sum = [0, 0, 0];
  let count = 0;
  for (let y = y0 ?? 0; y < (y1 ?? 0); y++) {
    for (let x = x0 ?? 0; x < (x1 ?? 0); x++) {
      if (alpha(x, y) < 0.9) continue;
      const near = [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => alpha(Math.min(N - 1, Math.max(0, x + dx)), Math.min(N - 1, Math.max(0, y + dy))) < 0.5));
      if (!near) continue;
      for (let c = 0; c < 3; c++) sum[c] = (sum[c] ?? 0) + (rgba[(y * N + x) * 4 + c] ?? 0);
      count++;
    }
  }
  return `#${sum
    .map((v) =>
      Math.round(count ? v / count : 128)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/** An icon's shape from its RGBA pixels (N × N, row by row), or null when nothing in it is opaque. */
export function shapeOf(rgba: Uint8Array, N: number = MEASURE_SIDE): IconShapeMeasure | null {
  const alpha = (x: number, y: number): number => (rgba[(y * N + x) * 4 + 3] ?? 0) / 255;
  let total = 0;
  let [x0, y0, x1, y1] = [N, N, 0, 0];
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const a = alpha(x, y);
      total += a;
      if (a <= 0.1) continue;
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x + 1), Math.max(y1, y + 1)];
    }
  }
  if (x1 <= x0 || y1 <= y0) return null;
  const w = x1 - x0;
  const h = y1 - y0;
  let inBox = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) inBox += alpha(x, y);
  const fill = inBox / (w * h);
  const aspect = Math.min(w, h) / Math.max(w, h);
  const k = Math.floor(N * 0.03);
  const canvasCorners = Math.min(
    patch(alpha, N, k, k, 2),
    patch(alpha, N, N - k - 2, k, 2),
    patch(alpha, N, k, N - k - 2, 2),
    patch(alpha, N, N - k - 2, N - k - 2, 2),
  );
  const s = Math.max(w, h) * 0.08;
  const boxCorners = Math.max(patch(alpha, N, x0, y0, s), patch(alpha, N, x1 - s, y0, s), patch(alpha, N, x0, y1 - s, s), patch(alpha, N, x1 - s, y1 - s, s));
  const solid = patch(alpha, N, x0 + w * 0.2, y0 + h * 0.2, Math.min(w, h) * 0.6);
  const coverage = total / (N * N);
  const box = [x0, y0, x1, y1] as const;
  let cls: IconShapeMeasure["cls"] = "free";
  if (coverage >= TEST.pictureCover && canvasCorners >= TEST.pictureCorner) cls = "picture";
  else if (aspect >= TEST.squareAspect && fill >= TEST.squareFill && boxCorners < TEST.squareCorner && solid >= TEST.solid) cls = "square";
  else if (aspect >= TEST.discAspect && discMatch(alpha, box) >= TEST.discIou) cls = "disc";
  const scale = cls === "disc" ? SCALE.disc : Math.max(SCALE.min, Math.min(SCALE.max, (GLOBE / (fill * aspect)) ** 0.5));
  const edge = edgeColour(rgba, N, alpha, box);
  return { box: [x0 / N, y0 / N, x1 / N, y1 / N], cls, scale: +scale.toFixed(3), glow: hexToOklch(edge).C >= 0.05 ? edge : null };
}
