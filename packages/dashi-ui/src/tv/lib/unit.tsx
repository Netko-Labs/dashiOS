/**
 * The TV's point. The login screen's output is scaled so that a screen is 540 points tall; the session's is not (its
 * desktop would be a quarter of itself), so there a TV's point is `unit` of the surface's: measures and words are
 * multiplied by it (decisions.md D1709).
 */

import { createContext, type ReactNode, useContext } from "react";
import { SPACE, scaled, TextSize, useTextSize } from "../../theme/index.ts";
import { TV } from "./measures.ts";

interface Sizes {
  readonly [name: string]: number | Sizes;
}
type Grown<T> = { readonly [K in keyof T]: T[K] extends number ? number : Grown<T[K]> };

const grow = <T extends Sizes>(sizes: T, unit: number): Grown<T> =>
  Object.fromEntries(Object.entries(sizes).map(([name, size]) => [name, typeof size === "number" ? size * unit : grow(size, unit)])) as Grown<T>;

interface Sized {
  tv: Grown<typeof TV>;
  space: Grown<typeof SPACE>;
}
export interface TvSizes extends Sized {
  /** One of those measures, grown with the words it holds. */
  tall: (measure: number) => number;
}

const cache = new Map<number, Sized>();
function sizesAt(unit: number): Sized {
  const known = cache.get(unit);
  if (known) return known;
  const sizes = { tv: grow(TV, unit), space: grow(SPACE, unit) };
  cache.set(unit, sizes);
  return sizes;
}

const Unit = createContext(1);

/** TV's measures and SPACE in the surface's points. */
export function useTv(): TvSizes {
  const unit = useContext(Unit);
  const words = useTextSize() / unit;
  return { ...sizesAt(unit), tall: (measure) => scaled(measure, words) };
}

/** Everything under it is laid out with TV points `unit` big, its words at `textSize` of them. */
export function TvPoints({ unit, textSize, children }: { unit: number; textSize: number; children: ReactNode }): ReactNode {
  return (
    <Unit.Provider value={unit}>
      <TextSize size={unit * textSize}>{children}</TextSize>
    </Unit.Provider>
  );
}
