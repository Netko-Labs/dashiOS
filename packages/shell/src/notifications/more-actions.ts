/**
 * What a notification's More menu holds (v10 menus, 8; D1735), for the
 * menus module, which draws it as its glass dropdown: on its popover for a
 * banner (the banner's own surface is only as big as the banner), over the
 * list for the notification area. A banner is held while its menu is open.
 */

import { useEffect } from "react";
import { moreRows, splitActions } from "./lib/more.ts";
import { type NotificationStore, useNotifications } from "./store.ts";
import type { MoreRow } from "./types.ts";

/**
 * More's rows for notification `id` (a live one for a `banner`, else the
 * area's), or null once it is gone, when `onGone` runs (the menu closes).
 */
export function useMoreActions(store: NotificationStore, id: number, banner: boolean, onGone: () => void): MoreRow[] | null {
  const { live, history } = useNotifications(store);
  const entry = (banner ? live : history).find((candidate) => candidate.id === id);
  const gone = entry === undefined || ("closed" in entry && entry.closed !== undefined);
  useEffect(() => {
    if (!banner) return;
    store.hold(id, true, "menu");
    return () => store.hold(id, false, "menu");
  }, [store, id, banner]);
  useEffect(() => {
    if (gone) onGone();
  }, [gone, onGone]);
  return gone ? null : moreRows(splitActions(entry).more);
}
