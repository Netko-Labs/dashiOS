/**
 * An event's right-click menu (the approved menus, 18 Dec), in the day,
 * week and month views and the all-day strip: Open (its popover), Edit
 * Event…, Duplicate, Move to ▸ (each calendar that shows, with its colour's
 * dot, the event's own ticked), Copy, and Delete, which asks first on a
 * repeating event as the popover's does. Pure: the window does what each
 * row says (use-event-menu.ts).
 */

import { MENU_DOT, MENU_SEPARATOR, type MenuCommand, type MenuEntry } from "@dashios/ui";
import type { Calendar, Occurrence } from "../../../src/shared/calendar/index.ts";
import type { ClockPrefs } from "../../../src/shared/time/index.ts";
import { shortDay, timeSpan, titleOf } from "./format.ts";

export interface EventMenuActions {
  open(): void;
  edit(): void;
  duplicate(): void;
  moveTo(calendarId: string): void;
  copy(): void;
  delete(): void;
  /** The clipboard can be written: Copy is on. */
  canCopy: boolean;
}

/** A calendar the event can move to: its name and its colour's dot. */
export interface MoveTarget {
  calendar: Pick<Calendar, "id" | "name">;
  /** The dot's colour, as the sidebar draws it. */
  color: string;
}

/** Move to's rows: every calendar the event can go to, its own ticked (and choosing it changes nothing). */
export function moveToRows(occurrence: Pick<Occurrence, "calendarId">, targets: readonly MoveTarget[], moveTo: (id: string) => void): MenuCommand[] {
  return targets.map(({ calendar, color }) => ({
    label: calendar.name,
    glyph: MENU_DOT,
    glyphColor: color,
    checked: calendar.id === occurrence.calendarId,
    onPress: () => {
      if (calendar.id !== occurrence.calendarId) moveTo(calendar.id);
    },
  }));
}

export function eventMenuItems(occurrence: Occurrence, targets: readonly MoveTarget[], actions: EventMenuActions): MenuEntry[] {
  return [
    { label: "Open", onPress: actions.open },
    { label: "Edit Event…", keys: "❖E", onPress: actions.edit },
    MENU_SEPARATOR,
    { label: "Duplicate", keys: "❖D", onPress: actions.duplicate },
    // Off with nowhere else to go (one calendar shows).
    { label: "Move to", items: moveToRows(occurrence, targets, actions.moveTo), disabled: targets.length < 2 },
    { label: "Copy", keys: "❖C", disabled: !actions.canCopy, onPress: actions.copy },
    MENU_SEPARATOR,
    { label: "Delete", keys: "⌫", destructive: true, onPress: actions.delete },
  ];
}

/** What Copy puts on the clipboard: the event as words, for a message or a note ("Design review", its day and time, its place). */
export function eventText(occurrence: Pick<Occurrence, "event" | "start" | "end">, prefs: ClockPrefs): string {
  const { event, start, end } = occurrence;
  const span = timeSpan(event, start, end, prefs);
  // A span within one day doesn't name it: the day goes first.
  const when = span.includes(",") || (event.allDay && span !== "All day") ? span : `${shortDay(start.slice(0, 10), prefs)}, ${span}`;
  return [titleOf(event), when, event.location.trim()].filter((line) => line !== "").join("\n");
}
