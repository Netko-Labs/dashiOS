/**
 * A banner's More menu, drawn on the menus' popover (v10 menus, 8; D1735):
 * the banner's own surface is only as big as the banner, so its menu opens
 * on the surface that covers the screen under the bar, where the stack says
 * the button is (stack.tsx `BannerMoreAt`). The banner stays while it is open.
 */

import { ActionsMore } from "./lib/more.tsx";
import type { NotificationStore } from "./store.ts";

export function BannerMore({
  store,
  at,
  width,
  onClose,
}: {
  store: NotificationStore;
  /** The banner's id, the menu's right edge `right` from the screen's right edge, and its top. */
  at: { id: number; right: number; y: number };
  /** The popover's width. */
  width: number;
  onClose: () => void;
}) {
  return <ActionsMore store={store} id={at.id} x={width - at.right} y={at.y} banner onClose={onClose} />;
}
