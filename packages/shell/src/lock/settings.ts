/**
 * What the person chooses for the lock (Settings › Lock screen, LK-9, LK-10, LK-6; decisions.md D989), kept in
 * settings.json's `lockScreen`: its widgets in placement b (the weather beside the clock, up to two cards
 * along the foot), whether their details show while locked (off: "Busy · in 49 min"), and whether one live
 * thing may show at rest (on). Nothing set is the default set: the weather, the next event, the batteries.
 */

/** The widgets the lock can show: the weather beside the clock, and the cards. */
export const LOCK_WIDGETS = ["weather", "calendar", "battery", "timer", "agents", "notes"] as const;
export type LockWidget = (typeof LOCK_WIDGETS)[number];

/** The ones that are cards along the foot (all but the weather), at most `MOST_CARDS` of them. */
export const LOCK_CARDS: readonly LockWidget[] = ["calendar", "battery", "timer", "agents", "notes"];
export const MOST_CARDS = 2;

/** What each is called in Settings › Lock screen. */
export const LOCK_WIDGET_NAMES: Readonly<Record<LockWidget, string>> = {
  weather: "Weather",
  calendar: "Next event",
  battery: "Batteries",
  timer: "Timer",
  agents: "Agents",
  notes: "Notes",
};

/** The default set (the decided list, D848): the weather, the next event, the batteries. */
export const DEFAULT_LOCK_WIDGETS: readonly LockWidget[] = ["weather", "calendar", "battery"];

export interface LockScreenSettings {
  widgets?: readonly LockWidget[];
  showDetails?: boolean;
  live?: boolean;
}

const isLockWidget = (value: unknown): value is LockWidget => LOCK_WIDGETS.some((each) => each === value);

/** A list `lockScreen.widgets` may hold: known widgets, each once, the weather and at most two cards. */
export function isLockWidgetList(value: unknown): value is LockWidget[] {
  if (!Array.isArray(value) || !value.every(isLockWidget)) return false;
  return new Set(value).size === value.length && value.filter((each) => each !== "weather").length <= MOST_CARDS;
}

/** `widgets` with `widget` added (a card only while there is room for it) or taken away. */
export function withWidget(widgets: readonly LockWidget[], widget: LockWidget, on: boolean): LockWidget[] {
  if (!on) return widgets.filter((each) => each !== widget);
  if (widgets.includes(widget)) return [...widgets];
  const cards = widgets.filter((each) => each !== "weather").length;
  return widget === "weather" ? ["weather", ...widgets] : cards < MOST_CARDS ? [...widgets, widget] : [...widgets];
}

/** What the lock shows: the weather or not, and the cards in order. */
export function lockWidgets(settings: LockScreenSettings | undefined): { weather: boolean; cards: LockWidget[] } {
  const widgets = settings?.widgets ?? DEFAULT_LOCK_WIDGETS;
  return { weather: widgets.includes("weather"), cards: widgets.filter((each) => each !== "weather").slice(0, MOST_CARDS) };
}

/** Whether details show while locked (LK-10: off by default), and whether a live thing may (LK-6: on). */
export const showsDetails = (settings: LockScreenSettings | undefined): boolean => settings?.showDetails === true;
export const showsLive = (settings: LockScreenSettings | undefined): boolean => settings?.live !== false;
