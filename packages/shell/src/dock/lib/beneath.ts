/**
 * A right click on the popover over the Dock (a menu is open) goes on to the Dock's surface: its host plays it at
 * the same place, so the icon there opens its menu in the same click (D1703). Popover and Dock both span the
 * screen's width; the Dock's surface stands `margin` over the screen's foot and is `height` tall.
 */

import type { NativeHostTransport } from "@mirinjs/metal";
import type { MenuController } from "../../menus/index.ts";

/** For a Dock host on `output`: takes the popover's right clicks over it for as long as the host is up (the call it returns stops it). */
export function passingRightClicks(
  menus: Pick<MenuController, "setBeneath">,
  output: string | undefined,
  height: number,
  margin: number,
): (host: Pick<NativeHostTransport, "simulate">) => () => void {
  return (host) =>
    menus.setBeneath(output, (x, fromBottom) => {
      const y = height + margin - fromBottom;
      if (y >= 0 && y < height) host.simulate({ kind: "contextmenu", x, y });
    });
}
