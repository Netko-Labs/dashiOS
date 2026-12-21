/**
 * What the person chooses for notifications (Settings › Notifications; decisions.md D1570 to D1579), kept in
 * settings.json's `notifications`: Focus's schedule and the apps it lets through, whether a notification's words
 * show, and each app's own choices, keyed by its desktop entry (or its name, for an app that sends none):
 *
 *   "notifications": { "preview": "unlocked", "scheduled": true, "from": "22:00", "to": "07:00",
 *                      "letThrough": ["dev.dashi.calendar"],
 *                      "apps": { "org.gnome.Fractal": { "show": "stays", "sound": false, "count": false } } }
 *
 * Nothing set is the default: words always show, no schedule, nothing let through but anything urgent, and every app
 * allowed, as banners, with a sound and its count on the Dock. Pure.
 */

import { isRecord } from "@dashios/schema";
import type { Notification } from "./types.ts";

/** "Show what a notification says": always, only while unlocked, or never. */
export const PREVIEWS = ["always", "unlocked", "never"] as const;
export type Preview = (typeof PREVIEWS)[number];

/** How an app's notifications show: a banner that goes by itself, one that stays until dismissed, or in the list only. */
export const SHOW_AS = ["banner", "stays", "list"] as const;
export type ShowAs = (typeof SHOW_AS)[number];

/** One app's choices as the file keeps them: only what differs from the default. */
export interface AppChoice {
  allow?: boolean;
  show?: ShowAs;
  sound?: boolean;
  count?: boolean;
}

export interface NotificationSettings {
  preview?: Preview;
  /** Focus turns on by itself every day from `from` to `to` ("22:00", "07:00"). */
  scheduled?: boolean;
  from?: string;
  to?: string;
  /** The apps whose banners show in Focus, by key. */
  letThrough?: readonly string[];
  apps?: Readonly<Record<string, AppChoice>>;
}

/** An app's choices with the defaults filled in. */
export interface AppPolicy {
  allow: boolean;
  show: ShowAs;
  sound: boolean;
  count: boolean;
}

/** The schedule "On a schedule" starts from: every day, 10 PM to 7 AM. */
export const DEFAULT_FOCUS_SCHEDULE = { from: "22:00", to: "07:00" } as const;
/** How many apps the file keeps choices for, and the list of apps let through holds. */
export const MOST_APPS = 128;

const KEY = /^[A-Za-z0-9][A-Za-z0-9 ._+-]{0,127}$/;

export const isPreview = (value: unknown): value is Preview => PREVIEWS.some((each) => each === value);
export const isShowAs = (value: unknown): value is ShowAs => SHOW_AS.some((each) => each === value);
/** A key an app's choices are kept under: a desktop entry's id, or an app's name. */
export const isAppKey = (value: unknown): value is string => typeof value === "string" && KEY.test(value);

const isOptional = (value: unknown, check: (value: unknown) => boolean): boolean => value === undefined || check(value);
const isBool = (value: unknown): boolean => typeof value === "boolean";

/** One app's choices as the file may hold them: the four keys, each of its kind, nothing else. */
export function isAppChoice(value: unknown): value is AppChoice {
  if (!isRecord(value)) return false;
  const known = ["allow", "show", "sound", "count"];
  return (
    Object.keys(value).every((key) => known.includes(key)) &&
    isOptional(value.allow, isBool) &&
    isOptional(value.show, isShowAs) &&
    isOptional(value.sound, isBool) &&
    isOptional(value.count, isBool)
  );
}

/** `notifications.apps`: at most `MOST_APPS` apps, each by a good key. */
export function isAppChoices(value: unknown): value is Record<string, AppChoice> {
  if (!isRecord(value)) return false;
  const entries = Object.entries(value);
  return entries.length <= MOST_APPS && entries.every(([key, choice]) => isAppKey(key) && isAppChoice(choice));
}

/** The key an app's choices are kept under: its desktop entry, else its name; "" when neither makes one. */
export function appKeyOf(notification: Pick<Notification, "desktopEntry" | "appName">): string {
  const entry = notification.desktopEntry.trim();
  if (isAppKey(entry)) return entry;
  const name = notification.appName.trim();
  return isAppKey(name) ? name : "";
}

/** An app's choices, the defaults filled in. */
export function appPolicy(settings: NotificationSettings | undefined, key: string): AppPolicy {
  const choice = key ? settings?.apps?.[key] : undefined;
  return { allow: choice?.allow !== false, show: choice?.show ?? "banner", sound: choice?.sound !== false, count: choice?.count !== false };
}

/** `apps` with one app's choice changed; a choice back at its default is dropped, and an app with none left goes. */
export function withAppChoice(apps: Readonly<Record<string, AppChoice>> | undefined, key: string, change: AppChoice): Record<string, AppChoice> {
  const merged: AppChoice = { ...apps?.[key], ...change };
  const kept: AppChoice = {
    ...(merged.allow === false ? { allow: false } : {}),
    ...(merged.show && merged.show !== "banner" ? { show: merged.show } : {}),
    ...(merged.sound === false ? { sound: false } : {}),
    ...(merged.count === false ? { count: false } : {}),
  };
  const next = { ...apps };
  if (Object.keys(kept).length > 0) next[key] = kept;
  else delete next[key];
  return next;
}

/** Whether Focus lets this app's banners through. */
export const letsThrough = (settings: NotificationSettings | undefined, key: string): boolean => key !== "" && (settings?.letThrough ?? []).includes(key);

/** Whether what a notification says is hidden now. */
export function hidesPreview(settings: NotificationSettings | undefined, locked: boolean): boolean {
  const preview = settings?.preview ?? "always";
  return preview === "never" || (preview === "unlocked" && locked);
}

/** The apps whose count the Dock hides ("Count on its Dock icon" off), by key. */
export function countsOff(settings: NotificationSettings | undefined): Set<string> {
  return new Set(
    Object.entries(settings?.apps ?? {})
      .filter(([, choice]) => choice.count === false)
      .map(([key]) => key),
  );
}

/** An app's one-line summary in Settings: "Banner · sound · count on the Dock", "List only", "Off". */
export function appSummary(policy: AppPolicy): string {
  if (!policy.allow) return "Off";
  const show = { banner: "Banner", stays: "Stays", list: "List only" }[policy.show];
  return [show, policy.sound ? "sound" : "no sound", ...(policy.count ? ["count on the Dock"] : [])].join(" · ");
}
