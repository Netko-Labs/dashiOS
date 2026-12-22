import { expect, test } from "bun:test";
import type { MenuEntry, MenuItem } from "@dashios/ui";
import { volumeMenu } from "../apps/files/lib/menus.ts";
import { Files, type WindowActions } from "../src/shared/file-browser/context.ts";
import type { Operations } from "../src/shared/file-browser/operations.ts";
import { Sidebar } from "../src/shared/file-browser/sidebar.tsx";
import type { FilesStore } from "../src/shared/file-browser/store.ts";
import type { FilesState } from "../src/shared/file-browser/store-state.ts";
import { mount } from "./support/portal-sheets.ts";
import { settle } from "./support/time.ts";

type Volume = FilesState["volumes"][number];

const fieldKit: Volume = {
  id: "/dev/sdb1",
  name: "Field Kit",
  mountPoint: "/run/media/alexk/Field Kit",
  device: "/dev/sdb1",
  fstype: "exfat",
  size: 64e9,
  ejectable: true,
  disk: "/dev/sdb",
};
const system: Volume = { id: "/", name: "Fedora", mountPoint: "/", device: "/dev/nvme0n1p3", fstype: "btrfs", size: 500e9, ejectable: false, disk: null };

const rows = (entries: MenuEntry[]): MenuItem[] => entries.filter((entry): entry is MenuItem => "label" in entry);
const shape = (entries: MenuEntry[]): string[] => entries.map((entry) => ("label" in entry ? `${entry.label}${entry.disabled ? " (off)" : ""}` : "-"));

function fakes(): { calls: string[]; store: FilesStore; ops: Operations; actions: WindowActions } {
  const calls: string[] = [];
  const store = { go: (to: { path: string }) => calls.push(`go ${to.path}`) } as unknown as FilesStore;
  const ops = {
    mountVolume: async (volume: Volume) => void calls.push(`mount ${volume.id}`),
    ejectVolume: async (volume: Volume) => void calls.push(`eject ${volume.id}`),
  } as unknown as Operations;
  const nothing = (): void => {};
  const actions: WindowActions = {
    rename: nothing,
    info: (path) => calls.push(`info ${path}`),
    openWith: nothing,
    newFolder: nothing,
    goToFolder: nothing,
    find: nothing,
    confirmEmptyTrash: nothing,
    confirmDelete: nothing,
    newWindow: (path) => calls.push(`window ${path}`),
    copyText: (text) => calls.push(`copy ${text}`),
    refocus: nothing,
  };
  return { calls, store, ops, actions };
}

test("a drive's menu is the mockup's, and each row does what it says (D1756)", () => {
  const { calls, ...deps } = fakes();
  const menu = volumeMenu(deps, fieldKit);
  expect(shape(menu)).toEqual(["Open", "Open in New Window", "-", "Details", "Copy Path", "-", "Eject"]);
  expect(rows(menu).find((row) => row.label === "Details")?.keys).toBe("❖I");
  for (const row of rows(menu)) row.onPress?.();
  const at = "/run/media/alexk/Field Kit";
  expect(calls).toEqual([`go ${at}`, `window ${at}`, `info ${at}`, `copy ${at}`, "eject /dev/sdb1"]);
});

test("a drive not mounted opens by mounting, and what needs its folder waits; a fixed disk has no Eject", () => {
  const { calls, ...deps } = fakes();
  const unmounted = volumeMenu(deps, { ...fieldKit, mountPoint: null });
  expect(shape(unmounted)).toEqual(["Open", "Open in New Window (off)", "-", "Details (off)", "Copy Path (off)", "-", "Eject"]);
  rows(unmounted)[0]?.onPress?.();
  expect(calls).toEqual(["mount /dev/sdb1"]);
  expect(shape(volumeMenu(deps, system)).at(-1)).toBe("Eject (off)");
});

test("a right-click on a drive in the narrow sidebar's rail asks for its menu", async () => {
  const { ops, actions } = fakes();
  const asked: string[] = [];
  const state = { location: { kind: "folder", path: "/home/alexk" }, volumes: [system, fieldKit] } as unknown as FilesState;
  const store = {
    env: { home: "/home/alexk", dirs: [], trash: { files: "/home/alexk/.local/share/Trash/files" } },
    subscribe: () => () => {},
    getSnapshot: () => state,
    go: () => {},
  } as unknown as FilesStore;
  const withMenu: WindowActions = { ...actions, volumeMenu: (point, id) => asked.push(`${id} at ${point.x},${point.y}`) };
  const { root, node, send } = mount(
    <Files.Provider value={{ store, ops, actions: withMenu }}>
      <Sidebar rail />
    </Files.Provider>,
  );
  await settle();
  send({ type: "contextmenu", nodeId: node("place:volume:/dev/sdb1:drop"), x: 30, y: 220 });
  await settle();
  expect(asked).toEqual(["/dev/sdb1 at 30,220"]);
  root.unmount();
});
