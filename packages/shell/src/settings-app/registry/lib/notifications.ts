/**
 * The rows of Notifications (the Notifications board; decisions.md D1570 to D1579): Focus, its schedule and what it
 * lets through, whether a notification's words show, and each app's four choices (the pane draws those for the app
 * that is open, keyed by it). The Focus switch keeps its agents' name, `do_not_disturb`. No row has a knob: the
 * board draws none, and a card keeps one left edge.
 */

import type { RowDef } from "../types.ts";
import { flag, storedChoice, storedSwitch } from "../values.ts";

const PREVIEW_OPTIONS = [
  { value: "always", label: "Always" },
  { value: "unlocked", label: "Unlocked" },
  { value: "never", label: "Never" },
] as const;

export const NOTIFICATION_ROWS = [
  {
    id: "notifications/do-not-disturb",
    title: "Focus",
    detail: "Hides banners; everything still lands in the list",
    keywords: ["dnd", "do not disturb", "focus", "quiet", "banners", "silence"],
    kind: "switch",
    value: flag("dnd"),
    agent: "do_not_disturb",
  },
  {
    id: "notifications/focus-schedule",
    title: "On a schedule",
    name: "Focus on a schedule",
    detail: "Focus turns on by itself every day",
    keywords: ["focus schedule", "night", "bedtime"],
    kind: "switch",
    value: storedSwitch("notifications", "scheduled", false),
  },
  { id: "notifications/focus-from", title: "From", name: "When Focus starts", partOf: "notifications/focus-schedule", kind: "choice" },
  { id: "notifications/focus-to", title: "To", name: "When Focus ends", partOf: "notifications/focus-schedule", kind: "choice" },
  {
    id: "notifications/let-through",
    title: "Let through",
    name: "Apps Focus lets through",
    detail: "Anything urgent",
    keywords: ["allowed apps", "breakthrough", "exceptions"],
    kind: "value",
  },
  {
    id: "notifications/preview",
    title: "Show what a notification says",
    name: "Notification previews",
    keywords: ["preview", "previews", "hide content", "privacy"],
    kind: "choice",
    options: PREVIEW_OPTIONS,
    value: storedChoice("notifications", "preview", "always", PREVIEW_OPTIONS, { unset: "always" }),
  },
  {
    id: "notifications/app-allow",
    title: "Allow notifications",
    name: "Allow an app's notifications",
    keywords: ["app notifications", "block notifications", "turn off notifications"],
    kind: "value",
  },
  {
    id: "notifications/app-show",
    title: "How they show",
    name: "How an app's notifications show",
    keywords: ["banner", "stays", "list only", "alert style"],
    kind: "value",
  },
  { id: "notifications/app-sound", title: "Play a sound", name: "An app's notification sound", keywords: ["sound", "alert sound"], kind: "value" },
  {
    id: "notifications/app-count",
    title: "Count on its Dock icon",
    name: "An app's count on the Dock",
    keywords: ["badge", "dock count", "unread count"],
    kind: "value",
  },
] as const satisfies readonly RowDef[];
