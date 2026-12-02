/**
 * "Apps keeping it awake" in Keep Awake's menu and its Control Center page
 * (keepawake/): each app holding the screen or the computer awake, with its
 * reason, once, and "Allow Sleep" beside them (store.ts `ignoreAll`, with
 * Keep Awake off). Keep Awake's own hold is never one of them. The battery
 * panel no longer lists them: one place says what keeps the computer awake.
 */

import type { Hold } from "./store.ts";

/** One app holding the computer awake, as a row shows it. */
export interface AwakeApp {
  /** The app's id as it asked (a desktop id or its name), for its icon. */
  appId: string;
  /** Its name ("Firefox"), or "An app" when it gave none. */
  name: string;
  /** Why, in its words ("Playing video"); empty when it said nothing. */
  reason: string;
}

/** Each app once, in the order they asked, with the first reason it gave. */
export function awakeApps(holds: readonly Hold[], nameOf: (appId: string) => string): AwakeApp[] {
  const apps = new Map<string, AwakeApp>();
  for (const hold of holds) {
    const name = (hold.appId && nameOf(hold.appId)) || hold.appId || "An app";
    if (!apps.has(name)) apps.set(name, { appId: hold.appId, name, reason: hold.reason });
  }
  return [...apps.values()];
}

/** One line per app, the reason after a dot ("Firefox · Playing video"). */
export function awakeLines(holds: readonly Hold[], nameOf: (appId: string) => string): string[] {
  return awakeApps(holds, nameOf).map((app) => (app.reason ? `${app.name} · ${app.reason}` : app.name));
}
