/**
 * The frost behind the clock over a person's photo (LK-2; decisions.md D1254): where the clock can't hold its floor
 * on the photo, the photo itself, blurred as the lock's paper glass is (σ `frost.blur`, saturation
 * `frost.saturation`) under the lock's milk by day and black by night, only as strong as the floor needs, gathered
 * behind the figures and feathered at its edge (σ `plate.feather`), so it reads as blurred glass, not a glow.
 *
 * The compositor's glass is a pane with a hard edge, so the frost is the Metal host's own: an SVG of the photo (its
 * file, placed as the compositor fills the screen with it, dimmed as the night dims it), blurred and masked by
 * resvg, which the lock draws as an `Image`. Nothing here draws a pixel: this is the markup, and the still as the
 * frost will show it, read for the clock's colour. Pure.
 */

import { LOCK_CLOCK, LOCK_SCREEN } from "@dashios/ui";
import { gaussian, type Still } from "./clock-colour.ts";

const { plate } = LOCK_SCREEN.clockColour;

/** How far a plate's feather reaches past its pill, and how far inside the pill's edge it is whole (σ). */
export const PLATE_REACH = 3;
const PLATE_WHOLE = 2;

/**
 * A plate's canvas (the frost's or the wash's), for figures `figures` wide and `height` tall with their top at `top`,
 * centred on a screen `width` wide; `scale` shrinks its room and its feather with a picture of the lock.
 */
export function plateBox(figures: number, height: number, top: number, width: number, scale = 1): { left: number; top: number; width: number; height: number } {
  const feather = plate.feather * scale;
  const grow = { x: plate.room.x * scale + (PLATE_WHOLE + PLATE_REACH) * feather, y: plate.room.y * scale + (PLATE_WHOLE + PLATE_REACH) * feather };
  const across = figures + 2 * grow.x;
  return { left: (width - across) / 2, top: top - grow.y, width: across, height: height + 2 * grow.y };
}

const linear = (byte: number): number => {
  const c = byte / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const byte = (value: number): number => {
  const v = Math.min(1, Math.max(0, value));
  return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
};

/** The still as the frost shows it: each channel blurred σ `sigma` still pixels, in light, as resvg's filter blurs. */
export function frostedStill(still: Still, sigma: number): Still {
  const n = still.width * still.height;
  const out = new Uint8Array(3 * n);
  for (let channel = 0; channel < 3; channel++) {
    const grid = new Float64Array(n);
    for (let i = 0; i < n; i++) grid[i] = linear(still.rgb[3 * i + channel] ?? 0);
    const blurred = gaussian(grid, still.width, still.height, Math.max(0.5, sigma));
    for (let i = 0; i < n; i++) out[3 * i + channel] = byte(blurred[i] ?? 0);
  }
  return { width: still.width, height: still.height, rgb: out };
}

export interface FrostPlan {
  /** The photo's file, an absolute path. */
  photo: string;
  /** The screen it fills, in points. */
  screen: { width: number; height: number };
  /** The frost's canvas on that screen (`plateBox`). */
  box: { left: number; top: number; width: number; height: number };
  /** How much the night dims the photo (0 by day; `PHOTO_NIGHT_DIM` while it follows Dark). */
  dim: number;
  /** The tint over the blur: the lock's milk by day, black by night, and how strong. */
  tint: { colour: string; alpha: number };
}

const round = (n: number): number => Math.round(n * 10) / 10;

/** XML's text for a path inside an attribute. */
const attribute = (text: string): string => text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/**
 * The frost's SVG: the photo placed as the screen shows it (covering it, centred) and moved so the canvas is the box,
 * blurred and saturated in a filter reaching 3σ past the canvas (no edge of the blur ever shows), dimmed, tinted,
 * and masked by a pill `PLATE_REACH` σ in from the canvas's edge, blurred σ `plate.feather`.
 */
export function frostMarkup(plan: FrostPlan): string {
  const { box, screen, tint } = plan;
  const [w, h] = [round(box.width), round(box.height)];
  const { blur, saturation } = plate.frost;
  const reach = 3 * blur;
  const inset = PLATE_REACH * plate.feather;
  const pill = { width: Math.max(1, box.width - 2 * inset), height: Math.max(1, box.height - 2 * inset) };
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`,
    "<defs>",
    `<filter id="frost" filterUnits="userSpaceOnUse" x="${-reach}" y="${-reach}" width="${round(w + 2 * reach)}" height="${round(h + 2 * reach)}">`,
    `<feGaussianBlur stdDeviation="${blur}"/><feColorMatrix type="saturate" values="${saturation}"/></filter>`,
    `<filter id="feather" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="${plate.feather}"/></filter>`,
    `<mask id="soft" maskUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}">`,
    `<rect x="${round(inset)}" y="${round(inset)}" width="${round(pill.width)}" height="${round(pill.height)}" rx="${round(pill.height / 2)}" fill="white" filter="url(#feather)"/>`,
    "</mask>",
    "</defs>",
    '<g mask="url(#soft)">',
    `<image href="${attribute(plan.photo)}" x="${round(-box.left)}" y="${round(-box.top)}" width="${round(screen.width)}" height="${round(screen.height)}" preserveAspectRatio="xMidYMid slice" filter="url(#frost)"/>`,
    plan.dim > 0 ? `<rect width="${w}" height="${h}" fill="${LOCK_CLOCK.solid.black}" fill-opacity="${plan.dim}"/>` : "",
    tint.alpha > 0 ? `<rect width="${w}" height="${h}" fill="${tint.colour}" fill-opacity="${round(tint.alpha * 100) / 100}"/>` : "",
    "</g>",
    "</svg>",
  ].join("");
}
