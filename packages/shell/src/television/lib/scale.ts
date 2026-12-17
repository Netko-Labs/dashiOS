/** How big things are on a TV: every screen is about 720 points tall, whatever its size in inches, as it is seen from a sofa. */

import { SCALES } from "@dashi/ui";
import type { ScaleFor } from "../../display-config/index.ts";
import { leavesRoom, type SavedScale } from "../../displays.ts";

const POINTS_TALL = 720;

/** The offered scale nearest to it; the one the person chose for the monitor wins. */
export function tvScaleFor(saved: SavedScale): ScaleFor {
  return (monitor, mode, rotation) => {
    const size = rotation === 90 || rotation === 270 ? { width: mode.height, height: mode.width } : { width: mode.width, height: mode.height };
    const chosen = saved(monitor);
    if (chosen !== undefined && leavesRoom(size, chosen)) return chosen;
    const wanted = size.height / POINTS_TALL;
    return SCALES.filter((scale) => leavesRoom(size, scale)).reduce<number>(
      (best, scale) => (Math.abs(scale - wanted) < Math.abs(best - wanted) ? scale : best),
      1,
    );
  };
}
