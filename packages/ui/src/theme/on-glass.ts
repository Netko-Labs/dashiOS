/**
 * What a tree paints with when it sits on glass (design.html GL-1, GL-5, CO-6, CO-9; decisions.md D770 to
 * D772, D838, D839). A surface that wears a level (`Frosted`, frosted.tsx) says so to everything under it
 * through `OnGlassContext`, and the palettes the kit reads (`useColors`, `useControlColors`, `useSurface`)
 * turn into their glass twins there:
 * - words are Ristretto's text and sub, as on a window's ground (GL-1): the floor keeps them 4.5:1 over
 *   whatever is behind; disabled words are the text at 40 %; a link is blue's ink;
 * - a control's edge is the glass control edge (`GLASS.edge`, CO-6), and a quiet fill is white laid on the
 *   glass (`GLASS.fill`);
 * - colours keep their inks (GL-5: no colour takes a step on glass; the floor counts them), and the
 *   selection is the chosen row's (CO-9: a wash by day, the deep tone by night).
 * A window without focus turns its selection neutral (CO-9): `WindowFocusContext`, which `AppWindow` sets.
 * Pure: the palettes are computed from their bases and cached.
 */

import { createContext } from "react";
import type { ControlPalette } from "./controls.ts";
import { GLASS, type GlassLevel } from "./glass.ts";
import { lightColors, type Palette } from "./palette.ts";
import { RISTRETTO_NEUTRALS } from "./ristretto.ts";
import type { Surface } from "./surface.ts";
import { ON_COLOUR } from "./tones.ts";

/** Where a tree sits on glass: its level and the backdrop's tone (`#rrggbb`), null until the compositor says. */
export interface OnGlass {
  level: GlassLevel;
  tone: string | null;
}

/** The glass the tree below sits on, or null: a window's ground. `Frosted` provides it. */
export const OnGlassContext = createContext<OnGlass | null>(null);

/** Whether the window the tree is drawn in has focus (CO-9: without it a selection is neutral). `AppWindow` provides it. */
export const WindowFocusContext = createContext(true);

/** The ink glass edges are drawn in by day. */
const INK = lightColors.text;

/** `#rrggbb` (or `#rrggbbaa`, whose α is dropped) at α `alpha`, 0 to 1. */
export function withAlpha(hex: string, alpha: number): string {
  const byte = Math.round(Math.min(1, Math.max(0, alpha)) * 255);
  return `${hex.slice(0, 7)}${byte.toString(16).padStart(2, "0")}`;
}

/** Words on glass (GL-1, D838): Ristretto's text and sub, whatever the backdrop. */
export function glassWords(dark: boolean): { primary: string; secondary: string } {
  const words = RISTRETTO_NEUTRALS[dark ? "dark" : "light"];
  return { primary: words.text, secondary: words.sub };
}

/** The glass control edge (CO-6, D766): the text at 56 % in Light, white at 44 % in Dark. */
export const glassEdge = (dark: boolean): string => (dark ? withAlpha(ON_COLOUR, GLASS.edge.dark) : withAlpha(INK, GLASS.edge.light));

/** A fill inside glass (a tile, a field, a quiet button, a bubble): white laid on the glass. */
export const glassFill = (dark: boolean, step = 0): string => withAlpha(ON_COLOUR, GLASS.fill[dark ? "dark" : "light"] + step);

/** How much more white a fill takes under the pointer. */
const FILL_HOVER = 0.12;

/** Disabled words on glass stay at 40 % (GL-1). */
const GLASS_DISABLED = 0.4;

/** A selection in a window without focus (CO-9): the text at 10 % (white by night), its words unchanged. */
function unfocused(base: Palette, dark: boolean): Partial<Palette> {
  return { selectionWash: withAlpha(dark ? ON_COLOUR : base.text, GLASS.selection.unfocusedWash), onSelection: base.text };
}

const painted = new WeakMap<Palette, Map<string, Palette>>();

/** The palette `base` (Light or Dark) turns into on `glass` (null: a window's ground) in a window `focused` or not. */
export function paintedPalette(base: Palette, dark: boolean, glass: OnGlass | null, focused: boolean): Palette {
  if (glass === null && focused) return base;
  const key = `${dark}|${glass?.level ?? ""}|${focused}`;
  let byKey = painted.get(base);
  if (!byKey) {
    byKey = new Map();
    painted.set(base, byKey);
  }
  const hit = byKey.get(key);
  if (hit) return hit;
  const selection = focused ? {} : unfocused(base, dark);
  const palette = glass === null ? { ...base, ...selection } : { ...onGlassPalette(base, dark), ...selection };
  byKey.set(key, palette);
  return palette;
}

function onGlassPalette(base: Palette, dark: boolean): Palette {
  const { primary, secondary } = glassWords(dark);
  const edge = glassEdge(dark);
  return {
    ...base,
    text: primary,
    textMuted: secondary,
    textDisabled: withAlpha(primary, GLASS_DISABLED),
    dot: primary,
    controlEdge: edge,
    checkbox: edge,
    button: glassFill(dark),
    tile: glassFill(dark),
    tileHover: glassFill(dark, FILL_HOVER),
  };
}

/** The panel look on glass: an off tile or row a fill, every outline the glass edge (CC-1, CO-6); words as on paper. */
export function glassControls(base: ControlPalette, dark: boolean): ControlPalette {
  const { primary, secondary } = glassWords(dark);
  return { ...base, off: glassFill(dark), offInk: primary, text: primary, muted: secondary, chip: glassFill(dark), edge: glassEdge(dark) };
}

/** A window's grounds on glass: a field, a card and a stripe are fills (words on a fill are checked on it, DE-4). */
export function glassSurface(base: Surface, dark: boolean): Surface {
  const fill = glassFill(dark);
  return { ...base, field: fill, card: fill, stripe: glassFill(dark, -GLASS.fill[dark ? "dark" : "light"] / 2) };
}

/**
 * A pick in the text, never the accent (CO-9's neutral look, where choosing is not what happens: the widget
 * gallery's chosen kind): the text at 10 %, no bar.
 */
export function inkPick(ink: string): { wash: string } {
  return { wash: withAlpha(ink, GLASS.selection.unfocusedWash) };
}
