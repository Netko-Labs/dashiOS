/**
 * Where everyone stands in the picker (LK-13): the chosen person in the middle, the others to both sides in the list's
 * order, round in a loop. Pure: picker.tsx draws it, `between` slides it.
 */

import { LOGIN_SCREEN, type PickerPlace } from "../../theme/index.ts";

const { places, hidden } = LOGIN_SCREEN;

/** How many steps from the middle each of `count` people is, left negative. */
function stepsFrom(index: number, chosen: number, count: number): number {
  // Two people keep their own sides, so one passes to the middle without crossing the other.
  if (count === 2) return index - chosen;
  const ahead = (index - chosen + count) % count;
  return ahead > count / 2 ? ahead - count : ahead;
}

/** Everyone's place with the `chosen`th in the middle; those past the row's ends are `hidden`, on their side. */
export function placesOf(chosen: number, count: number): PickerPlace[] {
  return Array.from({ length: count }, (_, index) => {
    const steps = stepsFrom(index, chosen, count);
    const place = places[Math.abs(steps)] ?? hidden;
    return { ...place, x: Math.sign(steps) * place.x };
  });
}

const mix = (from: number, to: number, t: number): number => from + (to - from) * t;

function slide(from: PickerPlace, to: PickerPlace, t: number): PickerPlace {
  return {
    x: mix(from.x, to.x, t),
    size: mix(from.size, to.size, t),
    words: mix(from.words, to.words, t),
    lift: mix(from.lift, to.lift, t),
    opacity: mix(from.opacity, to.opacity, t),
  };
}

/** `t` of the way from one row to another. Who goes round the loop leaves by their own side and comes in by the other. */
export function between(from: readonly PickerPlace[], to: readonly PickerPlace[], t: number): PickerPlace[] {
  return to.map((goal, index) => {
    const start = from[index] ?? goal;
    if (start.x * goal.x >= 0) return slide(start, goal, t);
    const away = { ...hidden, x: Math.sign(start.x) * hidden.x };
    if (t < 0.5) return slide(start, away, t * 2);
    return slide({ ...hidden, x: Math.sign(goal.x) * hidden.x }, goal, t * 2 - 1);
  });
}
