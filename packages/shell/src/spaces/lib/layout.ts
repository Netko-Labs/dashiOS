/**
 * "Each screen has its own Desktops" (settings.json `spaces.perScreen`, on by
 * default; decisions.md D1640, D1641) turned on or off while things run: the
 * plan the compositor's `space-layout` carries out in one request. Pure, so
 * the rules are tested.
 *
 *   - Split: every screen gets the shared row's Desktops, each with the
 *     windows of that Desktop that are on it, and their names; a full-screen
 *     window's Desktop goes to its window's screen alone.
 *   - Join: the rows become one, Desktop by Desktop: the first Desktop of each
 *     screen is Desktop 1, and so on, the windows keeping their screen and
 *     their order; a full-screen Desktop stays right after the Desktop it came
 *     from. A name is the first screen's that has one.
 */

import type { SpaceNames, SpaceRow } from "../types.ts";
import { desktopOrdinal, type Slots } from "./slots.ts";

/** One Space of the new layout: the old Spaces whose windows it takes, and its screen. */
export interface LaidSpace {
  from: number[];
  screen: string | null;
}

export interface LayoutPlan {
  spaces: LaidSpace[];
  /** The full-screen Desktops of the new layout (slots.ts). */
  slots: (number | null)[];
  /** The names, by Desktop of the new layout. */
  names: SpaceNames;
}

const nameOf = (names: SpaceNames, slots: Slots, space: number): string | null => names[desktopOrdinal(slots, space)] ?? null;

/** What becomes of `space`'s windows and the Spaces that hold on to it: the first new Space taking from it. */
export const newIndexOf = (plan: LayoutPlan, space: number): number | null => {
  const index = plan.spaces.findIndex((laid) => laid.from.includes(space));
  return index >= 0 ? index : null;
};

/**
 * The shared row of `count` Spaces split over `screens` (in order: each screen's Desktops after
 * the one before's). `screenOf` says which screen a full-screen window is on.
 */
export function splitPlan(
  count: number,
  slots: Slots,
  names: SpaceNames,
  screens: readonly string[],
  screenOf: (window: number) => string | undefined,
): LayoutPlan {
  const plan: LayoutPlan = { spaces: [], slots: [], names: [] };
  const [first] = screens;
  if (first === undefined) return plan;
  for (const screen of screens) {
    for (let space = 0; space < count; space++) {
      const owner = slots[space] ?? null;
      if (owner !== null && (screenOf(owner) ?? first) !== screen) continue;
      plan.spaces.push({ from: [space], screen });
      plan.slots.push(owner);
      if (owner === null) plan.names.push(nameOf(names, slots, space));
    }
  }
  return plan;
}

/** The Desktops of one row, each with the full-screen Desktops after it. */
function groupsOf(row: SpaceRow, slots: Slots): number[][] {
  const groups: number[][] = [];
  for (const space of row.spaces) {
    const last = groups.at(-1);
    if ((slots[space] ?? null) !== null && last) last.push(space);
    else groups.push([space]);
  }
  return groups;
}

/** The rows joined into the one row every screen shares, Desktop by Desktop. */
export function joinPlan(rows: readonly SpaceRow[], slots: Slots, names: SpaceNames): LayoutPlan {
  const plan: LayoutPlan = { spaces: [], slots: [], names: [] };
  const grouped = rows.map((row) => groupsOf(row, slots));
  const longest = Math.max(0, ...grouped.map((groups) => groups.length));
  for (let at = 0; at < longest; at++) {
    const groups = grouped.flatMap((each) => {
      const group = each[at];
      return group ? [group] : [];
    });
    const desktops = groups.flatMap(([head]) => (head !== undefined && (slots[head] ?? null) === null ? [head] : []));
    if (desktops.length > 0) {
      plan.spaces.push({ from: desktops, screen: null });
      plan.slots.push(null);
      plan.names.push(desktops.map((space) => nameOf(names, slots, space)).find((name) => name !== null) ?? null);
    }
    for (const group of groups) {
      for (const space of group) {
        const owner = slots[space] ?? null;
        if (owner === null) continue;
        plan.spaces.push({ from: [space], screen: null });
        plan.slots.push(owner);
      }
    }
  }
  return plan;
}
