/**
 * The glyph's contact shadow on the glass (design.html IC-1; the Mochi set's `desk/src/nyuhaku/engine.js`): its alpha
 * blurred a little and set down, kept out of the glyph's own cuts, by day in its deepest tone and kept a hair off its
 * outline (at the Dock's size it ate the edge), by night black.
 */

import type { IconMode } from "./tones.ts";

/** How far the shadow closes a glyph before it is cut out (1024 units; 64 when not named): 0 keeps it out of the cuts between separate parts. */
const CONTACT_CLOSE: Readonly<Record<string, number>> = { files: 0, agents: 0, voice: 0, store: 14, browser: 0 };

/** σ 6, 6 down; by day kept 8 units off the glyph's outline. */
const CONTACT: Readonly<Record<IconMode, { sigma: number; dy: number; keep: number }>> = {
  light: { sigma: 6, dy: 6, keep: 8 },
  dark: { sigma: 6, dy: 6, keep: 0 },
};

const f = (value: number): number => +value.toFixed(3);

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
