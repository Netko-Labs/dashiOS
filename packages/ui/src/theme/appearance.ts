/**
 * Which palette to paint with. Dark Mode is the host's decision (the shell's
 * Control Center keeps it), so @dashios/ui only reads it through this store: a
 * process connects its source once, before it renders anything
 * (`setAppearanceSource`), and every component repaints when it changes.
 * Unconnected, everything paints light.
 *
 * `Appearance` paints one part of a window in a mode of its own, whatever
 * Dark Mode says: the Components gallery shows each control in Light and
 * Dark side by side with it. Apps don't use it (every window follows Dark
 * Mode, CO-8); it is for showing both.
 *
 * The same source says the person's accent (one of Ristretto's ten, CO-10);
 * a source without one, or null, is mauve, the default. It says whether
 * Increase contrast is on too (D1162): cards and tiles keep a 3:1 edge.
 */

import { createContext, createElement, type ReactNode, useContext, useSyncExternalStore } from "react";
import type { AccentName } from "./accent/index.ts";
import { OnGlassContext, paintedPalette, WindowFocusContext } from "./on-glass.ts";
import type { Palette } from "./palette.ts";
import { paletteFor } from "./palette-for.ts";

export interface AppearanceSource {
  subscribe(listener: () => void): () => void;
  isDark(): boolean;
  /** The accent, or null for the default (mauve). */
  accent?(): AccentName | null;
  /** Increase contrast (Settings › Accessibility, D1162); none: off. */
  increaseContrast?(): boolean;
  /** Add words and shapes (Settings › Accessibility, D1164, D1251): every switch shows its mark, a knob that is on its tick; none: off. */
  wordsAndShapes?(): boolean;
}

const LIGHT: AppearanceSource = { subscribe: () => () => {}, isDark: () => false };

let source: AppearanceSource = LIGHT;

/** Connect where Dark Mode comes from; call it before the first render. */
export function setAppearanceSource(next: AppearanceSource): void {
  source = next;
}

/** A mode fixed for part of the tree (`Appearance`), or null to follow Dark Mode. */
const Fixed = createContext<boolean | null>(null);

/** Everything under it paints in `dark` (true) or light (false), whatever Dark Mode is. */
export function Appearance({ dark, children }: { dark: boolean; children?: ReactNode }): ReactNode {
  return createElement(Fixed.Provider, { value: dark }, children);
}

/** Dark Mode, right now (or the mode an `Appearance` above fixed); repaints the caller when it flips. */
export function useDark(): boolean {
  const fixed = useContext(Fixed);
  const live = useSyncExternalStore(source.subscribe, source.isDark);
  return fixed ?? live;
}

/** Dark Mode itself, whatever an `Appearance` above fixed: the mode the compositor draws glass in. */
export function useSessionDark(): boolean {
  return useSyncExternalStore(source.subscribe, source.isDark);
}

const noAccent = (): null => null;
const noContrast = (): boolean => false;

/** Whether Increase contrast is on (D1162): cards and tiles keep a 3:1 edge; repaints the caller when it changes. */
export function useIncreaseContrast(): boolean {
  return useSyncExternalStore(source.subscribe, source.increaseContrast ?? noContrast);
}

/** Whether Add words and shapes is on (D1164, D1251): switches show their marks, knobs their ticks; repaints the caller when it changes. */
export function useWordsAndShapes(): boolean {
  return useSyncExternalStore(source.subscribe, source.wordsAndShapes ?? noContrast);
}

/** The accent right now (null: the default, mauve); repaints the caller when it changes. */
export function useAccent(): AccentName | null {
  return useSyncExternalStore(source.subscribe, source.accent ?? noAccent);
}

/**
 * The palette to paint with right now: on glass (`Frosted` above) its glass twin, and in a window without
 * focus with a neutral selection (theme/on-glass.ts).
 */
export function useColors(): Palette {
  const dark = useDark();
  return paintedPalette(paletteFor(dark, useAccent()), dark, useContext(OnGlassContext), useContext(WindowFocusContext));
}
