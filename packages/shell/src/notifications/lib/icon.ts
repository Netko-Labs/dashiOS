/**
 * Which icon a notification wears, and which picture it shows. An app can give an icon name in the
 * `image-path` hint, an icon name or path in `app_icon`, or a `desktop-entry` that names its launcher; the first
 * that resolves wins, else the generic icon. A file in `image-path` (or pixels in `image-data`, saved as one) is
 * its picture, the thumbnail beside its words (D1576), not its icon.
 */

import { existsSync } from "node:fs";
import { loadEntries } from "../../entries.ts";
import type { Entry } from "../../shared/app-entries/index.ts";
import { iconPath, resolveIcon } from "../../shared/apps/index.ts";
import type { Notification } from "../types.ts";

let entries: Entry[] | null = null;
const lookedFor = new Set<string>();

/** The installed apps, read the first time a notification has no icon of its own (and again for an app not among them). */
function installed(): Entry[] {
  entries ??= loadEntries();
  return entries;
}

export interface IconSources {
  /** An icon name or absolute path to a file, as `resolveIcon` takes. */
  resolve(name: string): string | null;
  /** The icon of the installed app with this desktop id. */
  entryIcon(id: string): string | null;
}

const generic = iconPath("generic");

export const defaultSources: IconSources = {
  resolve(name) {
    const found = resolveIcon(name);
    return found === generic ? null : found;
  },
  entryIcon(id) {
    let entry = installed().find((candidate) => candidate.id === id);
    // An app installed since the list was read: read it again, once per id.
    if (!entry && !lookedFor.has(id)) {
      lookedFor.add(id);
      entries = loadEntries();
      entry = entries.find((candidate) => candidate.id === id);
    }
    return entry && existsSync(entry.icon) ? entry.icon : null;
  },
};

/** The notification's picture: a file `image-path` named, or its pixels saved; null without one. */
export const pictureOf = (notification: Pick<Notification, "imagePath">): string | null =>
  notification.imagePath.startsWith("/") ? notification.imagePath : null;

export function notificationIcon(notification: Pick<Notification, "imagePath" | "appIcon" | "desktopEntry">, sources: IconSources = defaultSources): string {
  const { appIcon, desktopEntry } = notification;
  const named = pictureOf(notification) ? "" : notification.imagePath;
  return (named && sources.resolve(named)) || (appIcon && sources.resolve(appIcon)) || (desktopEntry && sources.entryIcon(desktopEntry)) || generic;
}
