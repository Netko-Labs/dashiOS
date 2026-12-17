/**
 * Text size (Settings › Appearance › Text size; settings.json
 * `appearance.textSize`): a factor the shell's surfaces multiply their type
 * by, rows growing with it. The host says where it comes from
 * (`setTextSizeSource`), as it does for Dark Mode; unconnected, it is 1.
 *
 * `TextSize` fixes it for part of the tree: a TV's home is laid out in points larger than the desktop's round it.
 */

import { createContext, createElement, type ReactNode, useContext, useSyncExternalStore } from "react";

/** The sizes offered: Default, Large, Larger, Largest. */
export const TEXT_SIZES = [1, 1.15, 1.3, 1.5] as const;
export const DEFAULT_TEXT_SIZE = 1;

export const isTextSize = (value: unknown): value is number => typeof value === "number" && (TEXT_SIZES as readonly number[]).includes(value);

export interface TextSizeSource {
  subscribe(listener: () => void): () => void;
  textSize(): number;
}

const STANDARD: TextSizeSource = { subscribe: () => () => {}, textSize: () => DEFAULT_TEXT_SIZE };

let source: TextSizeSource = STANDARD;

/** Connect where the text size comes from; call it before the first render. */
export function setTextSizeSource(next: TextSizeSource): void {
  source = next;
}

/** A size fixed for part of the tree (`TextSize`), or null to follow the person's. */
const Fixed = createContext<number | null>(null);

/** Everything under it reads its words at `size`, whatever the person's text size is. */
export function TextSize({ size, children }: { size: number; children?: ReactNode }): ReactNode {
  return createElement(Fixed.Provider, { value: size }, children);
}

/** The text size now (1 is the standard, or the one a `TextSize` above fixed); repaints the caller when it changes. */
export function useTextSize(): number {
  const fixed = useContext(Fixed);
  const live = useSyncExternalStore(source.subscribe, source.textSize);
  return fixed ?? live;
}

/** The text size now, outside a component (a surface sized when it opens: the menu bar, D1165). */
export function currentTextSize(): number {
  return source.textSize();
}

/** A measure at text size `size`, in whole pixels (type and the rows that hold it). */
export function scaled(px: number, size: number): number {
  return Math.round(px * size);
}
