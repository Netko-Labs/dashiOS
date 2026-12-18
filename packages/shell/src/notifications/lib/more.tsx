/**
 * A notification's actions as buttons and More (v10 menus, 8; D1735): three
 * or fewer are all buttons; past three, the first two stay buttons and the
 * rest go in More's menu, hung from the More button, its right edge on the
 * button's. The menu draws a line between a run of two or more actions that
 * share their first word ("Snooze 1 Hour", "Snooze Until Tomorrow") and
 * the actions beside it, so a kind of action stands apart.
 */

import { type MenuEntry, PopupMenu } from "@dashi/ui";
import { useEffect } from "react";
import { type NotificationStore, useNotifications } from "../store.ts";
import type { Notification, NotificationAction } from "../types.ts";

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
export function moreEntries(more: readonly NotificationAction[], invoke: (key: string) => void): MenuEntry[] {
  const entries: MenuEntry[] = [];
  let before: NotificationAction[] | null = null;
  for (const run of runs(more)) {
    if (before && (before.length > 1 || run.length > 1)) entries.push({ type: "separator" });
    for (const action of run) entries.push({ label: action.label || action.key, onPress: () => invoke(action.key) });
    before = run;
  }
  return entries;
}

/**
 * More's menu for notification `id`, its right edge at `x` and its top at
 * `y` (`moreMenuOrigin` of the button). A banner's (`banner`) holds the banner
 * while it is open; the menu closes when the notification goes.
 */
export function ActionsMore({
  store,
  id,
  x,
  y,
  banner,
  onClose,
}: {
  store: NotificationStore;
  id: number;
  x: number;
  y: number;
  banner: boolean;
  onClose: () => void;
}) {
  const { live, history } = useNotifications(store);
  const entry = (banner ? live : history).find((candidate) => candidate.id === id);
  const gone = entry === undefined || ("closed" in entry && entry.closed !== undefined);
  useEffect(() => {
    if (!banner) return;
    store.hold(id, true, "menu");
    return () => store.hold(id, false, "menu");
  }, [store, id, banner]);
  useEffect(() => {
    if (gone) onClose();
  }, [gone, onClose]);
  if (gone) return null;
  const items = moreEntries(splitActions(entry).more, (key) => store.invoke(id, key));
  return <PopupMenu testID={`note-more:${id}`} x={x} y={y} anchor="end" items={items} onClose={onClose} />;
}
