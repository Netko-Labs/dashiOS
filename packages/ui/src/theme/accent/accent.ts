/**
 * The accent the person picks (Settings › Appearance › Accent colour; settings.json `appearance.accent`): one of
 * Ristretto's ten, mauve by default (docs/design.html CO-10; decisions.md D835). Each is drawn the one way
 * (tones.ts): by day every accent fill under white words is the colour's Light tone where white holds 4.5:1 on
 * it (mauve, red, blue), else its deep tone; by night always its deep tone. The chosen row and selected text are
 * its Light tone at 20 % and 30 % by day, its deep tone under white by night; lines and glyphs in the accent take
 * its ink by day and its Dark tone by night. Under the pointer a fill goes a step deeper, and another while held
 * (D833). Custom…, the eyedropper and the wallpaper's colour left the row with Kombu; a choice saved before Mochi
 * is read as the nearest of the ten (D862).
 *
 * The accent paints what is chosen, on, and what goes ahead (CO-2). Never glass, an icon, the lock, the agents'
 * marks, the focus ring, an error, a warning, success or attention.
 */

import { deepen, hexToOklch } from "../lib/oklch.ts";
import { ACCENT_CHOICES, RISTRETTO } from "../ristretto.ts";
import { toneOf } from "../tones.ts";

export type AccentName = (typeof ACCENT_CHOICES)[number];

/** What nobody chose: mauve. */
export const DEFAULT_ACCENT: AccentName = "mauve";

export const isAccentName = (value: unknown): value is AccentName => typeof value === "string" && (ACCENT_CHOICES as readonly string[]).includes(value);

/** How Settings names it ("Accent colour · Mauve"). */
export const accentLabel = (name: AccentName): string => `${name.charAt(0).toUpperCase()}${name.slice(1)}`;

/** Under the pointer, and held: OKLCH lightness this much deeper each step (D833). */
export const ACCENT_STEP = 0.04;

/** The palette keys the accent owns (palette.ts), drawn for one choice in one mode. */
export interface AccentTokens {
  /** A fill under white: a switch's track, a tick, a lit row, a chosen pill or segment, a count. */
  selection: string;
  selectionHover: string;
  selectionPressed: string;
  /** The button that goes ahead: the same fill (UI-8). */
  primary: string;
  primaryHover: string;
  primaryPressed: string;
  /** The chosen row: a 20 % wash by day under the text, the deep tone by night under white. */
  selectionWash: string;
  /** Selected text: a 30 % wash by day, the deep tone by night. */
  textSelection: string;
  /** Lines and glyphs in the accent: a ring, progress, a sidebar's glyphs. */
  accentInk: string;
}

/** Selected text's alpha byte by day (30 %), deeper than the chosen row's 20 %. */
const TEXT_WASH = "4D";

const drawn = new Map<string, AccentTokens>();

/** `name`'s tokens in Light or Dark (cached). */
export function accentTokens(name: AccentName, dark: boolean): AccentTokens {
  const key = `${name}|${dark}`;
  const known = drawn.get(key);
  if (known) return known;
  const tone = toneOf(name, dark);
  const hover = deepen(tone.fill, ACCENT_STEP);
  const pressed = deepen(tone.fill, 2 * ACCENT_STEP);
  const tokens: AccentTokens = {
    selection: tone.fill,
    selectionHover: hover,
    selectionPressed: pressed,
    primary: tone.fill,
    primaryHover: hover,
    primaryPressed: pressed,
    selectionWash: tone.wash,
    textSelection: dark ? tone.wash : `${RISTRETTO[name].light}${TEXT_WASH}`,
    accentInk: dark ? RISTRETTO[name].dark : RISTRETTO[name].ink.light,
  };
  drawn.set(key, tokens);
  return tokens;
}

/**
 * The presets before Mochi, as their nearest of the ten (D862): Kombu was the default and is the default's,
 * Nori's graphite has no hue to keep.
 */
const BEFORE_MOCHI: Readonly<Record<string, AccentName>> = { kombu: "mauve", ai: "blue", momo: "pink", wasabi: "green", kuri: "peach", nori: "mauve" };

/** Below this chroma a colour has no hue worth keeping. */
const HUELESS = 0.07;

const hueGap = (a: number, b: number): number => {
  const gap = Math.abs(a - b) % 360;
  return gap > 180 ? 360 - gap : gap;
};

/** The one of the ten whose Light tone's hue is nearest `hex`'s; the default for a grey. */
export function nearestAccent(hex: string): AccentName {
  const { C, H } = hexToOklch(hex);
  if (C < HUELESS) return DEFAULT_ACCENT;
  let best: AccentName = DEFAULT_ACCENT;
  let gap = Number.POSITIVE_INFINITY;
  for (const name of ACCENT_CHOICES) {
    const each = hueGap(H, hexToOklch(RISTRETTO[name].light).H);
    if (each < gap) [best, gap] = [name, each];
  }
  return best;
}

const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * The accent a stored setting names: one of the ten, or a choice saved before Mochi (`{preset}`, `{custom}`,
 * `{wallpaper: true}`) as the nearest of the ten; null for anything else.
 */
export function accentFromSetting(value: unknown): AccentName | null {
  if (isAccentName(value)) return value;
  if (typeof value !== "object" || value === null || Array.isArray(value) || Object.keys(value).length !== 1) return null;
  const preset: unknown = Reflect.get(value, "preset");
  if (typeof preset === "string") return BEFORE_MOCHI[preset] ?? null;
  const custom: unknown = Reflect.get(value, "custom");
  if (typeof custom === "string") return HEX.test(custom) ? nearestAccent(custom) : null;
  return Reflect.get(value, "wallpaper") === true ? DEFAULT_ACCENT : null;
}
