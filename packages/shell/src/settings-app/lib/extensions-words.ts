/**
 * Settings › Extensions in words (panes/extensions.tsx): each extension's
 * kind and maker, its byline, and what it can reach, one row per
 * permission, in plain words (permissions.ts in @dashi/applet), saying
 * which ask for the password. Pure.
 */

import {
  asksForPassword,
  COMMANDS_CONSENT,
  consentNames,
  describePermission,
  type InstalledApplet,
  type Manifest,
  type Permission,
  permissionName,
} from "@dashi/applet";
import type { ExtensionKind } from "../../applets/index.ts";

/** The filter over the list, as the board draws it. */
export type ExtensionFilter = "all" | ExtensionKind;

export const FILTERS: ReadonlyArray<{ value: ExtensionFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "menu-bar", label: "Menu bar" },
  { value: "launcher", label: "Launcher" },
  { value: "widgets", label: "Widgets" },
];

const KIND_WORDS: Readonly<Record<ExtensionKind, string>> = {
  "menu-bar": "Menu bar applet",
  launcher: "Launcher extension",
  widgets: "Widget",
};

export const kindWords = (kind: ExtensionKind): string => KIND_WORDS[kind];

/** Who made it: Dashi for its own. */
export const makerOf = (applet: Pick<InstalledApplet, "manifest" | "record">): string =>
  applet.record.firstParty === true ? "Dashi" : applet.manifest.author.name;

/** The list's second line: "Menu bar applet · Netko Labs". */
export const listLine = (applet: Pick<InstalledApplet, "manifest" | "record">, kind: ExtensionKind): string => `${kindWords(kind)} · ${makerOf(applet)}`;

/** How it came: signed by its catalog, added by hand, or part of Dashi. */
export function originWords(record: InstalledApplet["record"]): string {
  if (record.firstParty === true) return "part of Dashi";
  return record.source === "catalog" ? "signed by its catalog" : "added by hand";
}

/** The header's line: "Menu bar applet · Netko Labs · 0.3.0 · signed by its catalog". */
export const bylineOf = (applet: Pick<InstalledApplet, "manifest" | "record">, kind: ExtensionKind): string =>
  [kindWords(kind), makerOf(applet), applet.manifest.version, originWords(applet.record)].join(" · ");

/** A permission's name on its row: short, the thing it reaches. */
function titleOf(permission: Permission): string {
  switch (permission.kind) {
    case "network":
      return "The network";
    case "host":
      return permission.host;
    case "account":
      return `Your ${permission.provider} account`;
    case "notifications":
      return "Notifications";
    case "hardware":
      return HARDWARE_TITLES[permission.scope];
    case "power-mode":
      return "Dashi's power mode";
    case "controls":
      return "Quick controls";
    case "dbus":
      return permission.name;
    case "files":
      return `${permission.folder[0]?.toUpperCase() ?? ""}${permission.folder.slice(1)}`;
  }
}

const HARDWARE_TITLES: Readonly<Record<Extract<Permission, { kind: "hardware" }>["scope"], string>> = {
  sensors: "Sensors",
  power: "Power settings",
  lighting: "Lights",
  fans: "Fans",
  tuning: "Tuning",
};

/** What the password note says: dashi-hardware asks for it, and keeps the answer a few minutes (polkit's auth_admin_keep). */
export const PASSWORD_NOTE = "asks for your password";

export interface ReachRow {
  /** The permission's name in install.json (`hardware.fans`, `launcher.commands`). */
  name: string;
  title: string;
  /** What it lets it do, in the consent sheet's words, and the password note when it asks. */
  detail: string;
  /** Allowed and not taken back. */
  on: boolean;
}

/** One row per thing it asks for, in its manifest's order: its permissions, then its commands in the launcher. */
export function reachRows(applet: Pick<InstalledApplet, "manifest" | "record">): ReachRow[] {
  const { manifest, record } = applet;
  const withheld = new Set(record.withheld ?? []);
  const on = (name: string): boolean => record.consent.includes(name) && !withheld.has(name);
  const rows = manifest.permissions.map((permission): ReachRow => {
    const name = permissionName(permission);
    const words = describePermission(permission);
    return { name, title: titleOf(permission), detail: asksForPassword(permission) ? `${words} · ${PASSWORD_NOTE}` : words, on: on(name) };
  });
  if (consentNames(manifest).includes(COMMANDS_CONSENT))
    rows.push({ name: COMMANDS_CONSENT, title: "Launcher commands", detail: commandsWords(manifest), on: on(COMMANDS_CONSENT) });
  return rows;
}

function commandsWords(manifest: Pick<Manifest, "commands">): string {
  const titles = manifest.commands.map((command) => command.title);
  return titles.length <= 2 ? titles.join(" · ") : `${titles.slice(0, 2).join(" · ")} and ${titles.length - 2} more`;
}

/** Control Center's tiles line: "Lid light, Fans" of those added, and "2 of 3". */
export function tilesWords(titles: readonly string[], added: readonly boolean[]): { detail: string; count: string } {
  const shown = titles.filter((_title, at) => added[at] === true);
  return { detail: shown.length > 0 ? shown.join(", ") : "None added", count: `${shown.length} of ${titles.length}` };
}

/** The detail's fixed row names, kept here so the pane draws words, not its own settings rows (they are an extension's facts). */
export const DETAIL_WORDS = {
  tiles: "Quick controls tiles",
  menuBar: "In the menu bar",
  launcher: "In the launcher",
  widgets: "Widgets",
  nothing: "Nothing beyond its own folder",
  withDashi: "Updates with Dashi",
  withDashiDetail: "Part of Dashi: it comes and goes with Dashi",
  automatic: "Update automatically",
  automaticDetail: "Unless a new version asks to reach more",
} as const;
