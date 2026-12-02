/**
 * Andon (行灯, a paper lantern): how the Dock and the taskbar say *now* (design.html AN-1 to AN-5; the Mochi set's
 * `desk/src/lamp.js`, way d, and `litdock.js`). A lamp lies behind the bar's milk, under the key: white under the
 * pointer (hover, pressed, a file dragged over), the app's own colour for the window in front, pink for a window that
 * asks; minimized is the dot alone. It says *now* for every app alike; Hotaru's reflection (IC-5) is the icons' own.
 *
 * The compositor draws the bar's blur and milk under everything the shell draws, so a lamp is drawn on the milk with
 * its colour taken towards the milk's by the milk's α: tint over (lamp over blur) is exactly lamp′ over (tint over
 * blur) when lamp′ = mix(lamp, tint, α). Under Reduce Transparency the bar is its solid twin and the lamps lie on it,
 * softer (AN-4). Pure: the pictures are SVG, drawn by lamp.tsx.
 */

import { GLASS, hexToOklch, oklchToHex, parseHex, RISTRETTO_MODES } from "@dashi/ui";
import type { IconMode } from "../../shared/icons/index.ts";

/** A key's state, as Andon reads it. */
export interface KeyState {
  hover: boolean;
  pressed: boolean;
  /** Its window is the one in front. */
  front: boolean;
  /** A window of it asks for attention (until the window is seen). */
  attention: boolean;
  /** Every window of it is minimized. */
  minimized: boolean;
  /** A file is dragged over it. */
  drag: boolean;
}

export const AT_REST: KeyState = { hover: false, pressed: false, front: false, attention: false, minimized: false, drag: false };

/** Where the key is: a tile in the Dock, or a key on the taskbar (a squircle plate round the glyph). */
export type AndonPlace = "dock" | "bar";

/** One lamp: a plate where the key is (k of its side), or a foot rising from its mark; its colour, α and blur. */
export interface Lamp {
  /** Which of a key's lamps (so each fades on its own). */
  role: "pointer" | "front" | "attention";
  shape: "plate" | "foot";
  colour: string;
  alpha: number;
  /** σ, in points. */
  blur: number;
  /** A plate's side as a share of the key's (1.24 in the Dock: the tile and a little round it). */
  k: number;
  /** A foot's width and height as shares of the key's, the share of its α it holds at `mid` (0..1) of its radius. */
  foot?: { wide: number; tall: number; hold: number; mid: number; below: number };
}

const WHITE: readonly [number, number, number] = [255, 255, 255];

const rgb = (hex: string): readonly number[] => parseHex(hex)?.rgb ?? WHITE;
const toHex = (c: readonly number[]): string =>
  `#${c
    .map((v) =>
      Math.round(Math.min(255, Math.max(0, v)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
/** `colour` laid at `alpha` over `ground` (as CSS composites, in sRGB). */
const mixRgb = (ground: readonly number[], colour: readonly number[], alpha: number): string =>
  toHex(ground.map((v, i) => v * (1 - alpha) + (colour[i] ?? 0) * alpha));

/** The lamp of the window in front (lamp.js `frontTone`, `lampTone`): every app's at one lightness, so none is brighter. */
export function frontTone(colour: string | null, mode: IconMode): string | null {
  const o = colour ? hexToOklch(colour) : null;
  if (mode === "dark") return !o || o.C < 0.05 ? null : oklchToHex({ L: 0.64, C: Math.min(o.C * 1.15, 0.16), H: o.H });
  // By day the milk over it is half white: the colour goes in deeper and comes out a clear pastel; no colour, a cool slate.
  if (!o || o.C < 0.05) return oklchToHex({ L: 0.62, C: 0.035, H: 262 });
  return oklchToHex({ L: 0.6, C: Math.min(o.C * 1.3, 0.21), H: o.H });
}

/** The pink of a window that asks: attention's own colour (CO-15). */
export const attentionTone = (mode: IconMode): string => RISTRETTO_MODES[mode].attention.fill;

/** A plate's side as a share of the key's, and its blur (σ, points): the Dock's lamp spills round the tile. */
const PLATE: Readonly<Record<AndonPlace, { k: number; blur: number }>> = { dock: { k: 1.24, blur: 5 }, bar: { k: 0.98, blur: 3 } };

/** The lamps a key lights in `state` (lamp.js `layers`, d; litdock.js). `colour`: the app's own (null: none of its own). */
export function keyLamps(state: KeyState, place: AndonPlace, mode: IconMode, colour: string | null): Lamp[] {
  const light = mode === "light";
  const lamps: Lamp[] = [];
  const plate = PLATE[place];
  const white = (alpha: number, k = plate.k, blur = plate.blur): Lamp => ({ role: "pointer", shape: "plate", colour: "white", alpha, blur, k });
  if (state.attention) {
    lamps.push({
      role: "attention",
      shape: "plate",
      colour: attentionTone(mode),
      alpha: light ? (place === "dock" ? 0.9 : 1) : place === "dock" ? 0.85 : 0.9,
      blur: plate.blur,
      k: plate.k,
    });
    return lamps;
  }
  if (state.front && !state.minimized) {
    const tone = frontTone(colour, mode);
    const foot = light
      ? { wide: place === "dock" ? 92 / 44 : 1.5, tall: place === "dock" ? 62 / 44 : 2.15, hold: 0.85, mid: place === "dock" ? 0.5 : 0.58, below: 0 }
      : { wide: place === "dock" ? 68 / 44 : 1.3, tall: place === "dock" ? 68 / 44 : 1.7, hold: 0, mid: 0.5, below: place === "dock" ? 9 / 44 : 0 };
    lamps.push({
      role: "front",
      shape: "foot",
      colour: tone ?? "white",
      alpha: tone ? 1 : 0.6,
      blur: light ? (place === "dock" ? 5 : 4) : place === "dock" ? 4 : 5,
      k: 1,
      foot,
    });
  }
  if (state.pressed) lamps.push(place === "bar" ? white(light ? 1 : 0.8, 0.86, 2) : white(light ? 1 : 0.8));
  else if (state.hover || state.drag) lamps.push(white(state.front ? (light ? 0.8 : 0.42) : light ? 1 : place === "dock" ? 0.6 : 0.62));
  return lamps;
}

/** A lamp's fill as it is drawn on the bar's milk (`tint` at α), or on its solid twin under Reduce Transparency. */
export function drawnLamp(lamp: Lamp, mode: IconMode, solid: boolean): { colour: string; alpha: number } {
  const own = lamp.colour === "white" ? WHITE : rgb(lamp.colour);
  if (solid) return { colour: toHex(own), alpha: lamp.alpha * (mode === "light" ? 0.55 : 0.42) };
  const thin = GLASS.levels.thin[mode];
  return { colour: mixRgb(own, rgb(thin.tint), thin.least), alpha: lamp.alpha };
}

/** How far a lamp's picture reaches past its shape, for its blur (3σ). */
const reach = (lamp: Lamp): number => Math.ceil(lamp.blur * 3);

/** The panel a key's lamps lie in, from the key's top left: its rect and its corners' radius (the Dock's 20). */
export interface LampClip {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
}

type Box = { x: number; y: number; width: number; height: number };

/** Whether a picture reaches into one of the panel's rounded corners, which the panel's own rectangle doesn't cut (D1034). */
export function inCorner(box: Box, clip: LampClip): boolean {
  const r = clip.radius;
  const side = box.x < clip.x + r || box.x + box.width > clip.x + clip.width - r;
  const end = box.y < clip.y + r || box.y + box.height > clip.y + clip.height - r;
  return side && end;
}

const f = (v: number): number => +v.toFixed(2);

/**
 * Where a lamp's picture lies on a key of `side` (its box from the key's top left), and the SVG drawn there. Metal cuts
 * the lamps' row to the panel's rectangle only: a lamp that reaches into a rounded corner is cut to the panel's shape in
 * its own picture (`clip`), so no light shows past the glass.
 */
export function lampPicture(lamp: Lamp, side: number, mode: IconMode, solid: boolean, clip?: LampClip): Box & { svg: string } {
  const fill = drawnLamp(lamp, mode, solid);
  const pad = reach(lamp);
  let box: Box;
  let defs = "";
  let shape: string;
  if (lamp.shape === "plate") {
    const w = side * lamp.k;
    box = { x: (side - w) / 2 - pad, y: (side - w) / 2 - pad, width: w + 2 * pad, height: w + 2 * pad };
    shape = `<rect x="${pad}" y="${pad}" width="${f(w)}" height="${f(w)}" rx="${f(w * (lamp.k > 1 ? 0.4 / 1.24 : 0.3))}" fill="${fill.colour}" fill-opacity="${f(fill.alpha)}" filter="url(#b)"/>`;
  } else {
    const foot = lamp.foot ?? { wide: 1.3, tall: 1.7, hold: 0.85, mid: 0.45, below: 0 };
    const w = side * foot.wide;
    const h = side * foot.tall;
    box = { x: (side - w) / 2 - pad, y: side + foot.below * side - h / 2 - pad, width: w + 2 * pad, height: h + 2 * pad };
    const stops = `<stop offset="0" stop-color="${fill.colour}" stop-opacity="${f(fill.alpha)}"/>${foot.hold > 0 ? `<stop offset="${foot.mid}" stop-color="${fill.colour}" stop-opacity="${f(fill.alpha * foot.hold)}"/>` : ""}<stop offset="1" stop-color="${fill.colour}" stop-opacity="0"/>`;
    defs = `<radialGradient id="g">${stops}</radialGradient>`;
    shape = `<ellipse cx="${f(pad + w / 2)}" cy="${f(pad + h / 2)}" rx="${f(w / 2)}" ry="${f(h / 2)}" fill="url(#g)" filter="url(#b)"/>`;
  }
  if (clip && inCorner(box, clip)) {
    defs += `<clipPath id="p"><rect x="${f(clip.x - box.x)}" y="${f(clip.y - box.y)}" width="${f(clip.width)}" height="${f(clip.height)}" rx="${f(clip.radius)}"/></clipPath>`;
    shape = `<g clip-path="url(#p)">${shape}</g>`;
  }
  return { ...box, svg: lampSvg(box.width, box.height, lamp.blur, defs, shape) };
}

const lampSvg = (width: number, height: number, blur: number, defs: string, body: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(width)} ${f(height)}" width="${f(width)}" height="${f(height)}">` +
  `<defs><filter id="b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${blur}"/></filter>${defs}</defs>${body}</svg>`;

/** The mark under a key: the Dock's dot (4, the app in front 10) or the taskbar's dash (6, the window in front 16). */
export function keyMark(state: KeyState, place: AndonPlace): { width: number; pink: boolean; strong: boolean } {
  const long = state.attention || (state.front && !state.minimized);
  if (place === "dock") return { width: state.front && !state.attention && !state.minimized ? 10 : 4, pink: state.attention, strong: true };
  return { width: long ? 16 : 6, pink: state.attention, strong: long };
}
