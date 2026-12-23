/** `LOGIN_SCREEN`'s hundredths as points on one screen: its shorter side is 100, and Text size grows the words. */

import type { TypeRole } from "../../theme/index.ts";

export interface LoginUnit {
  /** A measure in points, to the half point. */
  at(share: number): number;
  /** A measure that holds words, grown with Text size. */
  grown(share: number): number;
  /** A role's size and line, grown with Text size. */
  words(role: TypeRole): { fontSize: number; lineHeight: number };
}

const half = (points: number): number => Math.round(points * 2) / 2;

export function loginUnit(size: { width: number; height: number }, textSize: number): LoginUnit {
  const point = Math.min(size.width, size.height) / 100;
  const grown = (share: number): number => half(share * point * textSize);
  return {
    at: (share) => half(share * point),
    grown,
    words: ({ size: words, line }) => ({ fontSize: grown(words), lineHeight: grown(line) }),
  };
}
