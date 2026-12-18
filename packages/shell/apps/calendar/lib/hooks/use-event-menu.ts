/**
 * An event's right-click menu, opened over the grid (the overlays' one menu)
 * and what its rows do here: the popover, the full sheet, a duplicate, the
 * event moved to another calendar, its words on the clipboard, a delete that
 * asks first on a repeat (event-menu.ts lists the rows).
 */

import type { Occurrence } from "../../../../src/shared/calendar/index.ts";
import type { ClockPrefs } from "../../../../src/shared/time/index.ts";
import type { Clipboard } from "../../../kit/index.ts";
import { eventMenuItems, eventText, type MoveTarget } from "../event-menu.ts";
import type { CalendarModel } from "../model.ts";
import type { CalendarState } from "../state.ts";
import { choosableCalendars } from "../target.ts";
import type { Grid } from "./use-grid.ts";
import type { Overlays } from "./use-overlays.ts";

export interface EventMenuInput {
  model: CalendarModel;
  state: CalendarState;
  prefs: ClockPrefs;
  overlays: Pick<Overlays, "setMenu">;
  grid: Pick<Grid, "showPopover" | "deleteOccurrence">;
  openSheet: (occurrence: Occurrence) => void;
  colorOf: (calendarId: string) => string;
  /** Copy's: none in a test that gives none, and Copy is greyed. */
  clipboard: Clipboard | undefined;
}

/** Copy, as the menu and the menu bar's Edit › Copy do it. */
export function copyEvent(clipboard: Clipboard | undefined, occurrence: Occurrence, prefs: ClockPrefs): void {
  if (clipboard?.canWrite) void clipboard.writeText(eventText(occurrence, prefs));
}

/** Duplicate, saying so as the menu bar's does. */
export function duplicateEvent(model: CalendarModel, occurrence: Occurrence): void {
  const copy = model.duplicate(occurrence);
  if (copy) model.say(`Duplicated “${copy.title}”.`);
}

/** Opens an event's menu at a point in the window. */
export function useEventMenu({
  model,
  state,
  prefs,
  overlays,
  grid,
  openSheet,
  colorOf,
  clipboard,
}: EventMenuInput): (occurrence: Occurrence, at: { x: number; y: number }) => void {
  return (occurrence: Occurrence, at: { x: number; y: number }): void => {
    const targets: MoveTarget[] = choosableCalendars(state.calendars, state.hidden, occurrence.calendarId).map((calendar) => ({
      calendar,
      color: colorOf(calendar.id),
    }));
    const items = eventMenuItems(occurrence, targets, {
      open: () => grid.showPopover(occurrence, { x: at.x, y: at.y, width: 0, height: 0 }),
      edit: () => openSheet(occurrence),
      duplicate: () => duplicateEvent(model, occurrence),
      moveTo: (calendarId) => model.moveEvent(occurrence, calendarId),
      copy: () => copyEvent(clipboard, occurrence, prefs),
      delete: () => grid.deleteOccurrence(occurrence),
      canCopy: clipboard?.canWrite === true,
    });
    overlays.setMenu({ x: at.x, y: at.y, items });
  };
}
