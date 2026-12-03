/**
 * The menu bar's status side when it runs out of room (docs/design.html,
 * "The menu bar"): the app's menus never give way, the status side does,
 * and at least `MENU_GAP` stays free between them. An item that has
 * narrower forms (an agent's "Your turn" chip: D1221) wears them first, one
 * step at a time, so it never pushes the others into "…". Then what can go
 * goes into "…" in a set order: apps' and applets' icons, the most recently
 * added first, then Sound, then Wi-Fi, then Do Not Disturb's moon. The clock,
 * Control Center, the battery, the agent mark and a recording never go:
 * whoever is watching stays in sight. "…" shows only when something went.
 * Pure: widths in, the keys shown and hidden out, and the forms worn.
 */

/** The least room between the app's menus and the status side. */
export const MENU_GAP = 24;
/** "…": a 22 px circle. */
export const MORE_WIDTH = 22;
/** Between the status side's items (the row's gap). */
export const STATUS_GAP = 4;
/** An item never drawn yet is taken to be this wide until it is measured. */
export const UNMEASURED = 30;

export interface FitItem {
  key: string;
  width: number;
  /** Its turn to go, lowest first; null never goes. */
  goes: number | null;
  /** The widths of its narrower forms, widest first: worn before anything goes into "…". */
  narrower?: readonly number[];
}

export interface Fit {
  /** In the bar's order. */
  shown: string[];
  /** In the bar's order: what "…" holds. */
  hidden: string[];
  /** The items worn narrower, and which of their narrower forms (1 is the first); absent when none is. */
  forms?: Record<string, number>;
}

const span = (items: readonly FitItem[], gap: number): number =>
  items.reduce((sum, item) => sum + Math.max(0, item.width), 0) + gap * Math.max(0, items.length - 1);

/** The items at their `step`th narrower form (each at its narrowest past it), and the forms that are. */
function narrowed(items: readonly FitItem[], step: number): { items: FitItem[]; forms: Record<string, number> } {
  const forms: Record<string, number> = {};
  const worn = items.map((item) => {
    const widths = item.narrower ?? [];
    if (widths.length === 0) return item;
    const form = Math.min(step, widths.length);
    forms[item.key] = form;
    return { ...item, width: widths[form - 1] ?? item.width };
  });
  return { items: worn, forms };
}

/**
 * Which items fit in `available` (the status side's room), in their order.
 * When all of them don't, the items with narrower forms wear them, a step at
 * a time, until everything fits (nothing goes into "…" for them); at their
 * narrowest, "…" takes `more` (and a gap) of the room and the items go in
 * their turn until the rest fit, or nothing else may go.
 */
export function fitStatus(items: readonly FitItem[], available: number, gap = STATUS_GAP, more = MORE_WIDTH): Fit {
  if (span(items, gap) <= available) return { shown: items.map((item) => item.key), hidden: [] };
  const steps = Math.max(0, ...items.map((item) => item.narrower?.length ?? 0));
  for (let step = 1; step <= steps; step++) {
    const worn = narrowed(items, step);
    if (span(worn.items, gap) <= available) return { shown: items.map((item) => item.key), hidden: [], forms: worn.forms };
  }
  const narrowest = narrowed(items, steps);
  const gone = goneToFit(narrowest.items, available, gap, more);
  return {
    shown: items.filter((item) => !gone.has(item.key)).map((item) => item.key),
    hidden: items.filter((item) => gone.has(item.key)).map((item) => item.key),
    ...(steps > 0 ? { forms: narrowest.forms } : {}),
  };
}

/** What goes into "…" so the rest fit beside it: the items in their turn, until they do or nothing else may go. */
function goneToFit(items: readonly FitItem[], available: number, gap: number, more: number): Set<string> {
  const turns = items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => item.goes !== null)
    .sort((a, b) => (a.item.goes ?? 0) - (b.item.goes ?? 0) || a.index - b.index);
  const gone = new Set<string>();
  const room = available - more - gap;
  for (const { item } of turns) {
    gone.add(item.key);
    if (
      span(
        items.filter((each) => !gone.has(each.key)),
        gap,
      ) <= room
    )
      break;
  }
  return gone;
}

/** The room the status side has: the bar's width less its padding, the menus, and the gap. */
export function statusRoom(barWidth: number, menusWidth: number, padding: number): number {
  return Math.max(0, barWidth - padding - menusWidth - MENU_GAP);
}

/** When Sound, Wi-Fi and the moon go: after every extra; Keep Awake's quiet bean before them, its bean on after them. */
export const GOES = { keepAwakeOff: 9_999, sound: 10_000, network: 10_001, dnd: 10_002, keepAwakeOn: 10_003 } as const;

/** An extra's turn: the store keeps the newest first, so the newest goes first. */
export const extraGoes = (index: number): number => index;

/**
 * The status side's row as drawn (menubar-status.tsx): the items shown, in
 * their order, with "…" (`more`) right of the extras still shown, where the
 * ones that went were, while something went. `moreAt` is "…"'s place among
 * the shown items (-1 without it). The keyboard walks this order
 * (menus/bar-keys.ts).
 */
export function statusRow(
  slots: readonly { key: string; extra?: boolean }[],
  hidden: readonly string[],
  more: string,
): { visible: string[]; moreAt: number; order: string[] } {
  const gone = new Set(hidden);
  const visible = slots.filter((slot) => !gone.has(slot.key)).map((slot) => slot.key);
  const lastExtra = slots.reduce((at, slot, index) => (slot.extra ? index : at), -1);
  const moreAt = hidden.length === 0 ? -1 : slots.filter((slot, index) => !gone.has(slot.key) && index <= lastExtra).length;
  const order = moreAt < 0 ? visible : [...visible.slice(0, moreAt), more, ...visible.slice(moreAt)];
  return { visible, moreAt, order };
}
