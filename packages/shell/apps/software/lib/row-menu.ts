/**
 * The right-click menus on Installed's rows (D1757): an app's, and an add-on's. Which one is open, at a point in
 * the window (one at a time, as the sheets are; window-overlay.tsx draws it), and what each holds.
 */

import type { InstalledApplet } from "@dashios/sdk";
import { MENU_SEPARATOR, type MenuEntry } from "@dashios/ui";
import { useSyncExternalStore } from "react";
import type { CatalogEntry, InstalledApp, Offer } from "../../../src/shared/software/index.ts";
import type { AppState } from "./model.ts";
import type { Actions } from "./parts.tsx";

export interface RowMenu {
  x: number;
  y: number;
  items: MenuEntry[];
}

let open: RowMenu | null = null;
const listeners = new Set<() => void>();

const tell = (): void => {
  for (const listener of [...listeners]) listener();
};

export const rowMenu = {
  open(point: { x: number; y: number }, items: MenuEntry[]): void {
    open = { x: point.x, y: point.y, items };
    tell();
  },
  close(): void {
    open = null;
    tell();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  current: (): RowMenu | null => open,
};

/** The row menu that is open, or null. */
export function useRowMenu(): RowMenu | null {
  return useSyncExternalStore(rowMenu.subscribe, rowMenu.current);
}

/** An installed app's: Open, Update (only while one waits), Show Details (its page), Copy App ID, Remove…. */
export function appMenuItems(app: InstalledApp, state: AppState, actions: Actions, copy: (text: string) => void): MenuEntry[] {
  return [
    { label: "Open", keys: "❖O", onPress: () => actions.launch(app.id) },
    { label: "Update", onPress: () => actions.update(app, app.name), disabled: state.kind !== "update" },
    MENU_SEPARATOR,
    { label: "Show Details", onPress: () => actions.openApp(app.id) },
    { label: "Copy App ID", onPress: () => copy(app.id) },
    MENU_SEPARATOR,
    { label: "Remove…", onPress: () => actions.remove(app), destructive: true, disabled: state.kind === "busy" },
  ];
}

/** Remove…; off for what comes with Dashi, which says so at the row's right (mockup 5, D1757). */
function removeRow(remove: () => void, dashi: boolean): MenuEntry {
  return dashi ? { label: "Remove…", onPress: remove, disabled: true, detail: "Part of Dashi" } : { label: "Remove…", onPress: remove, destructive: true };
}

export interface AddOnFacts {
  /** It has an item in the menu bar that is on: Open opens its popover or window. */
  opens: boolean;
  /** It keeps settings: Settings… opens their sheet. */
  settings: boolean;
}

/**
 * An installed add-on's: Open, Settings, Show Details, Copy ID, Remove…. One that comes with Dashi can't be removed
 * (the row says "Part of Dashi"), so its Remove… is off.
 */
export function addOnMenuItems(
  applet: InstalledApplet,
  facts: AddOnFacts,
  actions: Actions,
  openSettings: (id: string) => void,
  copy: (text: string) => void,
): MenuEntry[] {
  const id = applet.manifest.id;
  return [
    { label: "Open", onPress: () => actions.openAppletItem(id), disabled: !facts.opens },
    { label: "Settings", onPress: () => openSettings(id), disabled: !facts.settings },
    MENU_SEPARATOR,
    { label: "Show Details", onPress: () => actions.openApplet(id) },
    { label: "Copy ID", onPress: () => copy(id) },
    MENU_SEPARATOR,
    removeRow(() => actions.removeApplet(applet), applet.record.firstParty === true),
  ];
}

/**
 * An app installed as a package: the app's menu, from the package's side. Its updates come with the system's
 * (Updates), so Update is off here; one that is part of Dashi can't be removed. Its ID is its desktop entry's.
 */
export function packageMenuItems(entry: CatalogEntry, offer: Offer, dashi: boolean, actions: Actions, copy: (text: string) => void): MenuEntry[] {
  const id = entry.desktopId?.replace(/\.desktop$/, "") ?? null;
  return [
    { label: "Open", keys: "❖O", onPress: () => actions.openPackage(entry), disabled: entry.desktopId === null },
    { label: "Update", onPress: () => {}, disabled: true },
    MENU_SEPARATOR,
    { label: "Show Details", onPress: () => actions.openEntry(entry.key, offer.source) },
    { label: "Copy App ID", onPress: () => id && copy(id), disabled: id === null },
    MENU_SEPARATOR,
    removeRow(() => actions.removePackage(entry, offer), dashi),
  ];
}
