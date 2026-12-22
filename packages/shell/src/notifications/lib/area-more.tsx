/**
 * A note's More menu in the notification area (v10 menus, 8; D1735): the
 * kit's solid menu, hung from the button by its right edge. Solid, not the
 * banner's glass: it lies over the area's own cards, in the same surface,
 * and glass there would let their words read through.
 */

import { type MenuEntry, PopupMenu } from "@dashios/ui";
import { useMoreActions } from "../more-actions.ts";
import type { NotificationStore } from "../store.ts";

export function AreaMore({ store, id, x, y, onClose }: { store: NotificationStore; id: number; x: number; y: number; onClose: () => void }) {
  const rows = useMoreActions(store, id, false, onClose);
  if (rows === null) return null;
  const items: MenuEntry[] = rows.map((row) =>
    row === null ? { type: "separator" } : { label: row.label || row.key, onPress: () => store.invoke(id, row.key) },
  );
  return <PopupMenu testID={`note-more:${id}`} x={x} y={y} anchor="end" items={items} onClose={onClose} />;
}
