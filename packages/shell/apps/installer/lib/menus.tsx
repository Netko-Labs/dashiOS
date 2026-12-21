/**
 * The Installer's right-click menus (D1758): a disk's, on the disk page (Get Info ❖I, Copy Device Path, Rescan
 * Disks ❖R), and the failure page's (Open Log, Show in Files, Copy Error, Copy Path). Nothing here erases or
 * chooses a disk: that stays on Continue. Get Info is the serial number and the partitions, to tell two alike disks
 * apart. The page holds one menu or one sheet at a time, and the disk page's two keys.
 */

import { MENU_SEPARATOR, type MenuEntry, PopupMenu } from "@dashios/ui";
import { View } from "@mirinjs/metal";
import { type ReactNode, useState } from "react";
import { spawnDetached } from "../../../src/shared/apps/index.ts";
import { InfoSheet } from "../../../src/shared/file-browser/file-sheets.tsx";
import { type Clipboard, systemClipboard } from "../../kit/index.ts";
import { type Disk, type DiskInfo, diskInfo, sizeLabel } from "./probe.ts";

/** Where the install writes what its tools said (dashi-live's dashi-install). */
export const INSTALL_LOG = "/var/log/dashi-install.log";

type Point = { x: number; y: number };

export interface DiskMenuActions {
  info(disk: Disk): void;
  copy(text: string): void;
  rescan(): void;
}

export function diskMenuItems(disk: Disk, actions: DiskMenuActions): MenuEntry[] {
  return [
    { label: "Get Info", keys: "❖I", onPress: () => actions.info(disk) },
    { label: "Copy Device Path", onPress: () => actions.copy(disk.path) },
    MENU_SEPARATOR,
    { label: "Rescan Disks", keys: "❖R", onPress: () => actions.rescan() },
  ];
}

export interface FailureMenuActions {
  open(path: string): void;
  copy(text: string): void;
}

/** The failure page's: the log's rows are off in a practice run, which writes none. */
export function failureMenuItems(error: string, log: string | null, actions: FailureMenuActions): MenuEntry[] {
  return [
    { label: "Open Log", onPress: () => log && actions.open(log), disabled: log === null },
    { label: "Show in Files", onPress: () => log && actions.open(log.slice(0, log.lastIndexOf("/")) || "/"), disabled: log === null },
    MENU_SEPARATOR,
    { label: "Copy Error", onPress: () => actions.copy(error) },
    { label: "Copy Path", onPress: () => log && actions.copy(log), disabled: log === null },
  ];
}

/** Get Info's rows: what the row says, then what lsblk says now, a row for each partition. */
export function diskInfoRows(disk: Disk, info: DiskInfo): [string, string][] {
  const partitions = info.partitions.map((part): [string, string] => [
    part.path,
    [sizeLabel(part.bytes), part.fstype, part.label === "" ? "" : `“${part.label}”`].filter(Boolean).join(" · "),
  ]);
  return [
    ["Size", sizeLabel(disk.bytes)],
    ["Device", disk.path],
    ["Connection", disk.transport === "" ? "Unknown" : disk.transport.toUpperCase()],
    ["Serial number", info.serial ?? "Not given"],
    ...(partitions.length === 0 ? [["Partitions", "None"] as [string, string]] : partitions),
  ];
}

export interface PageMenus {
  /** A disk's menu at a point. */
  diskMenu(disk: Disk, at: Point): void;
  /** The failure page's menu at a point. */
  failureMenu(error: string, log: string | null, at: Point): void;
  /** Get Info for a disk (its menu, or ❖I on the chosen one). */
  info(disk: Disk): void;
  /** The menu or sheet that is open, over the page. */
  overlay: ReactNode;
}

export interface MenuSystem {
  clipboard: Clipboard;
  /** `gio open`: the log in its app, the folder in Files. */
  open(path: string): void;
  diskInfo(path: string): Promise<DiskInfo>;
}

const SYSTEM: MenuSystem = {
  clipboard: systemClipboard(),
  open: (path) => spawnDetached(["gio", "open", path]),
  diskInfo,
};

export function usePageMenus(rescan: () => void, system: MenuSystem = SYSTEM): PageMenus {
  const [menu, setMenu] = useState<{ at: Point; items: MenuEntry[] } | null>(null);
  const [sheet, setSheet] = useState<{ disk: Disk; info: DiskInfo | null } | null>(null);
  const copy = (text: string): void => void system.clipboard.writeText(text);
  const info = (disk: Disk): void => {
    setMenu(null);
    setSheet({ disk, info: null });
    void system.diskInfo(disk.path).then((found) => setSheet((now) => (now?.disk.path === disk.path ? { disk, info: found } : now)));
  };
  const overlay = sheet ? (
    <InfoSheet
      name={sheet.disk.name}
      rows={sheet.info ? diskInfoRows(sheet.disk, sheet.info) : []}
      {...(sheet.info ? {} : { status: "Reading the disk…" })}
      onClose={() => setSheet(null)}
    />
  ) : menu ? (
    <PopupMenu testID="installer-menu" x={menu.at.x} y={menu.at.y} items={menu.items} onClose={() => setMenu(null)} />
  ) : null;
  return {
    diskMenu: (disk, at) => setMenu({ at, items: diskMenuItems(disk, { info, copy, rescan }) }),
    failureMenu: (error, log, at) => setMenu({ at, items: failureMenuItems(error, log, { open: system.open, copy }) }),
    info,
    overlay,
  };
}

/** The disk page's keys while nothing is over it: ❖I, Get Info for the chosen disk; ❖R, Rescan Disks. */
export function DiskKeys({ chosen, onInfo, onRescan }: { chosen: Disk | null; onInfo: (disk: Disk) => void; onRescan: () => void }) {
  return (
    <View
      testID="installer-keys"
      onWindowKeyDown={(event) => {
        if (!event.meta || event.ctrl || event.alt || event.shift) return;
        if (event.key === "i" && chosen) onInfo(chosen);
        else if (event.key === "r") onRescan();
      }}
      style={{ position: "absolute", left: 0, top: 0, width: 0, height: 0 }}
    />
  );
}
