/**
 * What the banners name to the glass floor (design.html GL-5; decisions.md D1003): their words are the text and the
 * sub on the glass (the plain floor), and each shows its app's symbolic glyph in the app's own colour on the quiet
 * disc (IC-7) and, critical, red's dot: marks, 3:1. Named as the banners shown change. Pure.
 */

import type { FloorNeed } from "@dashios/ui";
import { symbolicOf } from "../shared/icons/index.ts";
import { notificationIcon } from "./lib/icon.ts";
import type { Notification } from "./types.ts";

/** The colours the banners shown show on their glass. */
export function bannerNeeds(banners: readonly Pick<Notification, "imagePath" | "appIcon" | "desktopEntry" | "urgency" | "quiet">[]): FloorNeed[] {
  const marks = new Set(
    banners.flatMap((banner) => (banner.quiet ? [] : [symbolicOf(notificationIcon(banner))?.colour ?? null])).filter((colour) => colour !== null),
  );
  if (banners.some((banner) => banner.urgency === "critical")) marks.add("red");
  return [...marks].map((colour) => ({ colour, as: "mark", onFill: true }));
}
