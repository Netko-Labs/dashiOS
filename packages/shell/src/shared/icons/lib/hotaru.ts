/**
 * Hotaru, the reflection (design.html IC-5; the Mochi set's `desk/src/lit.js`, way d, no lamp): while an app runs its
 * glyph stays exactly as drawn and the frosted milk round it faintly catches its colour: the glyph's alpha closed,
 * blurred broad and low, kept off its edge, behind the veil, never under the glyph. And the glyph's contact shadow on
 * the glass. Every number here is the set's: what the files can't say (how far each icon's light closes it) is kept
 * by icon, as the set keeps it (`desk/src/set.js`).
 */

import type { IconMode } from "./tones.ts";

/** The running level: the reflection at this share of the sheets' (`desk/src/policy.js`, LEVEL.run.d). */
export const RUNNING = 0.85;

/** The reflection's strengths per mode: α, the blur's gain and σ (on 1024), how far off the glyph it starts (`keepOff`). */
export const REFLECTION: Readonly<Record<IconMode, { alpha: number; gain: number; sigma: number; keepOff: number; close: number }>> = {
  light: { alpha: 0.6, gain: 1.3, sigma: 140, keepOff: 10, close: 64 },
  dark: { alpha: 1, gain: 2, sigma: 110, keepOff: 22, close: 64 },
};

/** In the taskbar there is no tile: the light lies on the bar's milk, broader and lower (IC-5). */
export const BARE = { sigma: 110, gain: 1.3, opacity: { light: 0.85, dark: 0.8 }, soft: 0.45 } as const;

/**
 * How far the reflection closes a glyph before it is cut out (1024 units; 64 when not named): 0 lets the light reach
 * between separate parts (Voice's bars, Agents' trail, Components' four); Preview's mountain is closed whole.
 */
const CLOSE: Readonly<Record<string, number>> = { files: 0, agents: 0, voice: 0, store: 14, browser: 0, screenshot: 30, components: 0, preview: 150 };
/** The same for the contact shadow, which keeps out of a glyph's own cuts: Hotaru's five, 64 for the rest. */
const CONTACT_CLOSE: Readonly<Record<string, number>> = { files: 0, agents: 0, voice: 0, store: 14, browser: 0 };

export const closeOf = (key: string, fallback: number): number => CLOSE[key] ?? fallback;
export const isClosed = (key: string): boolean => key in CLOSE;

/** The contact shadow: σ 6, 6 down; by day kept 8 units off the glyph's outline (at the Dock's size it ate the edge). */
const CONTACT: Readonly<Record<IconMode, { sigma: number; dy: number; keep: number }>> = {
  light: { sigma: 6, dy: 6, keep: 8 },
  dark: { sigma: 6, dy: 6, keep: 0 },
};

const f = (value: number): number => +value.toFixed(3);

/**
 * A light round the glyph: its alpha blurred (`sigma`, `gain`), kept only outside its silhouette closed by `close`
 * (its marks stay clean) and `gap` off it, flooded in `colour` at `alpha`. The region is the whole canvas, in user
 * space, so a wide light is never cut into a band.
 */
export function haloFilter(id: string, colour: string, alpha: number, sigma: number, close: number, gain: number, gap: number): string {
  const keep =
    gap > 0 ? `<feMorphology in="cl" operator="dilate" radius="${gap}" result="cg"/><feGaussianBlur in="cg" stdDeviation="${gap * 0.5}" result="keep"/>` : "";
  return (
    `<filter id="${id}" filterUnits="userSpaceOnUse" x="-320" y="-320" width="1664" height="1664" color-interpolation-filters="sRGB">` +
    `<feMorphology in="SourceAlpha" operator="dilate" radius="${close}" result="d"/><feMorphology in="d" operator="erode" radius="${close}" result="cl"/>${keep}` +
    `<feGaussianBlur in="SourceAlpha" stdDeviation="${sigma}" result="b0"/><feComponentTransfer in="b0" result="b"><feFuncA type="linear" slope="${gain}"/></feComponentTransfer>` +
    `<feComposite in="b" in2="${gap > 0 ? "keep" : "cl"}" operator="out" result="ring"/>` +
    `<feFlood flood-color="${colour}" flood-opacity="${f(alpha)}"/><feComposite in2="ring" operator="in"/></filter>`
  );
}

/** The glyph's contact shadow on the glass, kept out of its own cuts; its colour the glyph's shade by day, black by night. */
export function contactFilter(id: string, key: string, mode: IconMode, colour: string, alpha: number): string {
  const radius = CONTACT_CLOSE[key] ?? 64;
  const C = CONTACT[mode];
  const clip =
    radius > 0
      ? `<feMorphology in="SourceAlpha" operator="dilate" radius="${radius}" result="cd"/><feMorphology in="cd" operator="erode" radius="${radius}" result="cl"/>`
      : "";
  const keep =
    C.keep > 0
      ? `<feMorphology in="SourceAlpha" operator="dilate" radius="${C.keep}" result="kc0"/><feGaussianBlur in="kc0" stdDeviation="${f(C.keep * 0.4)}" result="kc"/>`
      : "";
  const out =
    clip && keep
      ? `<feComposite in="o0" in2="cl" operator="out" result="o1"/><feComposite in="o1" in2="kc" operator="out" result="o"/>`
      : clip
        ? `<feComposite in="o0" in2="cl" operator="out" result="o"/>`
        : keep
          ? `<feComposite in="o0" in2="kc" operator="out" result="o"/>`
          : `<feOffset in="o0" dy="0" result="o"/>`;
  return (
    `<filter id="${id}" filterUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024" color-interpolation-filters="sRGB">${clip}${keep}` +
    `<feGaussianBlur in="SourceAlpha" stdDeviation="${C.sigma}"/><feOffset dy="${C.dy}" result="o0"/>${out}` +
    `<feFlood flood-color="${colour}" flood-opacity="${f(alpha)}"/><feComposite in2="o" operator="in" result="s"/>` +
    `<feMerge><feMergeNode in="s"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`
  );
}
