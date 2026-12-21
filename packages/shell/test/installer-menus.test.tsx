import { expect, test } from "bun:test";
import type { MenuEntry, MenuItem } from "@dashios/ui";
import { View } from "@mirinjs/metal";
import { DiskKeys, diskInfoRows, diskMenuItems, failureMenuItems, type MenuSystem, usePageMenus } from "../apps/installer/lib/menus.tsx";
import { type Disk, parseDiskInfo } from "../apps/installer/lib/probe.ts";
import { DiskList } from "../apps/installer/lib/rows.tsx";
import { mount } from "./support/portal-sheets.ts";
import { settle, shows } from "./support/time.ts";

// The Installer's menus (D1758): a disk's, which never chooses or erases one, and the failure page's.

const SAMSUNG: Disk = { path: "/dev/nvme0n1", name: "Samsung SSD 990 PRO 1TB", bytes: 1_000_204_886_016, transport: "nvme", removable: false };
const USB: Disk = { path: "/dev/sda", name: "SanDisk Ultra", bytes: 30_752_000_000, transport: "usb", removable: true, unavailable: "The Dashi USB drive" };

const rows = (entries: MenuEntry[]): MenuItem[] => entries.filter((entry): entry is MenuItem => "label" in entry);
const shape = (entries: MenuEntry[]): string[] => entries.map((entry) => ("label" in entry ? `${entry.label}${entry.disabled ? " (off)" : ""}` : "-"));

test("a disk's menu gets info, copies its path and rescans; nothing in it chooses or erases", () => {
  const calls: string[] = [];
  const menu = diskMenuItems(SAMSUNG, {
    info: (disk) => calls.push(`info ${disk.path}`),
    copy: (text) => calls.push(`copy ${text}`),
    rescan: () => calls.push("rescan"),
  });
  expect(shape(menu)).toEqual(["Get Info", "Copy Device Path", "-", "Rescan Disks"]);
  expect(rows(menu).map((row) => row.keys ?? "")).toEqual(["❖I", "", "❖R"]);
  for (const row of rows(menu)) row.onPress?.();
  expect(calls).toEqual(["info /dev/nvme0n1", "copy /dev/nvme0n1", "rescan"]);
});

test("the failure page's menu opens and copies the log; a practice run has no log", () => {
  const calls: string[] = [];
  const actions = { open: (path: string) => calls.push(`open ${path}`), copy: (text: string) => calls.push(`copy ${text}`) };
  const menu = failureMenuItems("Making the partitions failed: /dev/nvme0n1 is busy.", "/var/log/dashi-install.log", actions);
  expect(shape(menu)).toEqual(["Open Log", "Show in Files", "-", "Copy Error", "Copy Path"]);
  for (const row of rows(menu)) row.onPress?.();
  expect(calls).toEqual([
    "open /var/log/dashi-install.log",
    "open /var/log",
    "copy Making the partitions failed: /dev/nvme0n1 is busy.",
    "copy /var/log/dashi-install.log",
  ]);
  expect(shape(failureMenuItems("It stopped.", null, actions))).toEqual(["Open Log (off)", "Show in Files (off)", "-", "Copy Error", "Copy Path (off)"]);
});

test("Get Info reads the serial number and the partitions from lsblk", () => {
  const info = parseDiskInfo({
    blockdevices: [
      {
        path: "/dev/nvme0n1",
        size: 1_000_204_886_016,
        type: "disk",
        serial: "S6B0NL0W123456 ",
        children: [
          { path: "/dev/nvme0n1p1", size: 629_145_600, fstype: "vfat", label: "", type: "part" },
          { path: "/dev/nvme0n1p2", size: 999_000_000_000, fstype: "btrfs", label: "fedora", type: "part" },
        ],
      },
    ],
  });
  expect(info.serial).toBe("S6B0NL0W123456");
  expect(diskInfoRows(SAMSUNG, info)).toEqual([
    ["Size", "1 TB"],
    ["Device", "/dev/nvme0n1"],
    ["Connection", "NVME"],
    ["Serial number", "S6B0NL0W123456"],
    ["/dev/nvme0n1p1", "629 MB · vfat"],
    ["/dev/nvme0n1p2", "999 GB · btrfs · “fedora”"],
  ]);
  expect(diskInfoRows(SAMSUNG, parseDiskInfo(null)).slice(3)).toEqual([
    ["Serial number", "Not given"],
    ["Partitions", "None"],
  ]);
});

test("Get Info finds the partitions when lsblk lists them beside the disk", () => {
  const info = parseDiskInfo({
    blockdevices: [
      { path: "/dev/vda", size: 85_899_345_920, type: "disk", serial: null },
      { path: "/dev/vda1", size: 629_145_600, fstype: "vfat", label: null, type: "part" },
      { path: "/dev/vda3", size: 83_120_619_520, fstype: "btrfs", label: "dashi", type: "part" },
    ],
  });
  expect(info.serial).toBeNull();
  expect(info.partitions.map((part) => part.path)).toEqual(["/dev/vda1", "/dev/vda3"]);
});

function DiskPageStandIn({
  system,
  chosen,
  onChoose,
  onRescan,
}: {
  system: MenuSystem;
  chosen: string[];
  onChoose: (path: string) => void;
  onRescan: () => void;
}) {
  const menus = usePageMenus(onRescan, system);
  return (
    <View style={{ flex: 1 }}>
      {!menus.overlay && <DiskKeys chosen={SAMSUNG} onInfo={menus.info} onRescan={onRescan} />}
      <DiskList disks={[SAMSUNG, USB]} chosen={chosen[0] ?? null} onChoose={onChoose} onMenu={menus.diskMenu} />
      {menus.overlay}
    </View>
  );
}

test("a right-click on a disk opens its menu without choosing it; Get Info shows the disk, and ❖R rescans", async () => {
  const copied: string[] = [];
  const chosen: string[] = [];
  let rescans = 0;
  const system: MenuSystem = {
    clipboard: {
      canWrite: true,
      writeText: async (text) => {
        copied.push(text);
        return true;
      },
      readText: async () => null,
    },
    open: () => {},
    diskInfo: async () => ({ serial: "S6B0NL0W123456", partitions: [] }),
  };
  const { root, node, send } = mount(<DiskPageStandIn system={system} chosen={chosen} onChoose={(path) => chosen.push(path)} onRescan={() => rescans++} />);
  await settle();
  send({ type: "windowkey", nodeId: node("installer-keys"), key: "r", ctrl: false, alt: false, shift: false, meta: true, repeat: false });
  expect(rescans).toBe(1);
  // The USB drive it started from can't be chosen, but its menu still copies its path.
  send({ type: "contextmenu", nodeId: node("installer-disk:/dev/sda"), x: 200, y: 160 });
  await settle();
  send({ type: "press", nodeId: await shows(root, "installer-menu:Copy Device Path") });
  await settle();
  expect(copied).toEqual(["/dev/sda"]);
  send({ type: "contextmenu", nodeId: node("installer-disk:/dev/nvme0n1"), x: 200, y: 100 });
  await settle();
  send({ type: "press", nodeId: await shows(root, "installer-menu:Get Info") });
  await settle();
  await shows(root, "info-sheet");
  expect(root.lastTree()).toContain("S6B0NL0W123456");
  expect(chosen).toEqual([]);
  root.unmount();
});
