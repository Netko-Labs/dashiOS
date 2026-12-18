/**
 * A notification's actions as buttons and More (v10 menus, 8; D1735): three
 * or fewer are all buttons; past three, the first two stay buttons and the
 * rest go in More's menu (the menus' glass dropdown, hung from the More
 * button, its right edge on the button's). The menu draws a line between a
 * run of two or more actions that share their first word ("Snooze 1 Hour",
 * "Snooze Until Tomorrow") and the actions beside it, so a kind of action
 * stands apart.
 */

import type { MoreRow, Notification, NotificationAction } from "../types.ts";

/** Buttons shown before More takes the rest. */
const BUTTONS = 3;

export interface SplitActions {
  buttons: NotificationAction[];
  more: NotificationAction[];
}

/** The buttons (every action but `default`, the click, and `inline-reply`, the reply field) and what More holds. */
export function splitActions(notification: Pick<Notification, "actions">): SplitActions {
  const all = notification.actions.filter((action) => action.key !== "default" && action.key !== "inline-reply");
  return all.length <= BUTTONS ? { buttons: all, more: [] } : { buttons: all.slice(0, BUTTONS - 1), more: all.slice(BUTTONS - 1) };
}

const firstWord = (action: NotificationAction): string => (action.label || action.key).trim().split(/\s+/)[0]?.toLowerCase() ?? "";

/** The actions in runs that share their first word, in order. */
function runs(more: readonly NotificationAction[]): NotificationAction[][] {
  const grouped: NotificationAction[][] = [];
  for (const action of more) {
    const last = grouped.at(-1);
    if (last && firstWord(last[0] as NotificationAction) === firstWord(action)) last.push(action);
    else grouped.push([action]);
  }
  return grouped;
}

/** More's rows: each action, with a line between two runs when either holds two or more. */
export function moreRows(more: readonly NotificationAction[]): MoreRow[] {
  const rows: MoreRow[] = [];
  let before: NotificationAction[] | null = null;
  for (const run of runs(more)) {
    if (before && (before.length > 1 || run.length > 1)) rows.push(null);
    rows.push(...run);
    before = run;
  }
  return rows;
}
