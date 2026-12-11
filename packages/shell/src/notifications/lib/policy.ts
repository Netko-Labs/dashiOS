/**
 * What the person's choices (settings.ts) make of one notification: whether it is kept at all, whether its banner
 * shows under Focus, whether it stays, whether it plays a sound; and the apps Settings lists. Pure.
 */

import { appKeyOf, appPolicy, letsThrough, type NotificationSettings } from "../settings.ts";
import type { Notification, NotifyInput, SeenApp } from "../types.ts";
import { MAX_APPS } from "./keep.ts";

/** Whether Focus holds this banner back: not when it is urgent, nor from an app it lets through. */
export function heldByFocus(notification: Pick<Notification, "urgency" | "desktopEntry" | "appName">, settings: NotificationSettings | undefined): boolean {
  return notification.urgency !== "critical" && !letsThrough(settings, appKeyOf(notification));
}

/** The notification as the person's choice for its app shows it: "Stays" never expires by itself. */
export function asChosen(input: NotifyInput, settings: NotificationSettings | undefined): NotifyInput {
  return appPolicy(settings, appKeyOf(input)).show === "stays" ? { ...input, expireTimeout: 0 } : input;
}

/** Whether its app's choice keeps it out of the banners ("List only"). */
export const listOnly = (notification: Pick<Notification, "desktopEntry" | "appName">, settings: NotificationSettings | undefined): boolean =>
  appPolicy(settings, appKeyOf(notification)).show === "list";

/** Whether its app's choice drops it ("Allow notifications" off). */
export const dropped = (notification: Pick<Notification, "desktopEntry" | "appName">, settings: NotificationSettings | undefined): boolean =>
  !appPolicy(settings, appKeyOf(notification)).allow;

/** Whether a new notification plays a sound: its app's choice, unless it asks for none or Focus holds it back. */
export function playsSound(notification: Notification, settings: NotificationSettings | undefined, focus: boolean): boolean {
  if (notification.revision > 0 || notification.sound?.silent || notification.quiet) return false;
  if (focus && heldByFocus(notification, settings)) return false;
  return appPolicy(settings, appKeyOf(notification)).sound;
}

/** The apps list with this notification's app first. */
export function withSeen(apps: readonly SeenApp[], notification: Notification, icon: string): readonly SeenApp[] {
  const key = appKeyOf(notification);
  if (!key || notification.quiet) return apps;
  const name = notification.appName.trim() || key;
  return [{ key, name, icon, last: notification.time }, ...apps.filter((app) => app.key !== key)].slice(0, MAX_APPS);
}
