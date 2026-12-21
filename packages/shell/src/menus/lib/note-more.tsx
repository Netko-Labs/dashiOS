/**
 * A notification's More menu as the menus draw it (v10 menus, 8; D1735):
 * their glass dropdown, its top-right at the More button's bottom-right
 * (`moreMenuOrigin`), with the rows the notifications give
 * (`useMoreActions`), for a banner: on the popover (popover kind
 * `banner-more`), over what lies under it. The area draws its own, solid
 * (notifications/lib/area-more.tsx).
 */

import type { Size } from "@dashios/ui";
import { NotificationArea, type NotificationAreaProps, type NotificationStore, useMoreActions } from "../../notifications/index.ts";
import type { MenuEntry, Popover } from "../types.ts";
import { BarDropdown } from "./view.tsx";

export function NoteMoreDropdown({
  store,
  id,
  banner,
  x,
  y,
  room,
  close,
}: {
  store: NotificationStore;
  id: number;
  banner: boolean;
  x: number;
  y: number;
  room: Size;
  close: () => void;
}) {
  const rows = useMoreActions(store, id, banner, close);
  if (rows === null) return null;
  const entries: MenuEntry<string>[] = rows.map((row) =>
    row === null ? { kind: "separator" } : { kind: "item", label: row.label || row.key, action: row.key },
  );
  return (
    <BarDropdown
      entries={entries}
      x={x}
      at={{ x, y }}
      alignRight
      room={room}
      onClose={close}
      onChoose={(key) => {
        close();
        store.invoke(id, key);
      }}
    />
  );
}

/** A banner's (popover kind `banner-more`): its right edge `right` from the screen's, its top at `y`. */
function BannerMoreDropdown({
  store,
  at,
  room,
  close,
}: {
  store: NotificationStore;
  at: { id: number; right: number; y: number };
  room: Size;
  close: () => void;
}) {
  return <NoteMoreDropdown store={store} id={at.id} banner x={room.width - at.right} y={at.y} room={room} close={close} />;
}

/** The notifications' popovers: the area, and a banner's More. */
export function NotificationPopovers({
  popover,
  area,
  room,
  close,
}: {
  popover: Popover | null;
  area: Omit<NotificationAreaProps, "startEditing">;
  room: Size;
  close: () => void;
}) {
  if (popover?.kind === "notification-center") return <NotificationArea {...area} startEditing={popover.editing === true} />;
  if (popover?.kind === "banner-more") return <BannerMoreDropdown store={area.store} at={popover} room={room} close={close} />;
  return null;
}
