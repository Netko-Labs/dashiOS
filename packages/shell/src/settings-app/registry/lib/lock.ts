/** The rows of Lock Screen (LK-6, LK-9, LK-10; decisions.md D989): the lock's widgets, their details, its live thing. */

import { DISPLAY, IMAGE, KEY, LOCK, SPARK } from "../../../shared/settings/index.ts";
import type { RowDef } from "../types.ts";
import { storedSwitch } from "../values.ts";

export const LOCK_ROWS = [
  {
    id: "lock-screen/turn-display-off",
    glyph: DISPLAY,
    title: "Turn display off after",
    name: "When the screens go dark",
    detail: "Set in Battery & Power, beside sleep.",
    keywords: ["screen saver"],
    kind: "action",
  },
  {
    id: "lock-screen/lock-now",
    glyph: LOCK,
    title: "Lock the screen",
    detail: "Covers the screen until you type your password.",
    keywords: ["lock"],
    kind: "action",
  },
  {
    id: "lock-screen/widgets",
    glyph: IMAGE,
    title: "Widgets on the lock",
    detail: "The weather beside the clock, and up to two cards above you.",
    keywords: ["lock screen widgets", "weather", "next event", "battery"],
    kind: "value",
    stack: true,
  },
  {
    id: "lock-screen/show-details",
    glyph: KEY,
    title: "Show details while locked",
    detail: "Event titles, notes and timer names. Off, the next event says “Busy · in 49 min”.",
    keywords: ["privacy", "lock screen details", "hide details"],
    kind: "switch",
    value: storedSwitch("lockScreen", "showDetails", false),
  },
  {
    id: "lock-screen/live",
    glyph: SPARK,
    title: "One live thing on the lock",
    detail: "Music, a timer, an agent that needs you.",
    keywords: ["live activity", "now playing on lock screen"],
    kind: "switch",
    value: storedSwitch("lockScreen", "live", true),
  },
  {
    id: "lock-screen/notifications",
    glyph: LOCK,
    title: "Notifications on the lock",
    detail: "None. Anything urgent comes as the live thing; previews are off everywhere until an app is allowed.",
    keywords: ["notifications on lock screen"],
    kind: "value",
  },
] as const satisfies readonly RowDef[];
