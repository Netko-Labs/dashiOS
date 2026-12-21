/**
 * The context menus' contents, decided from the selection and where the window is looking, in groups (PA-9); each row
 * shows its menu-bar key from the one table (UI-17). A file's right-click menu leads its rows with glyphs, as the
 * frames draw it (desktop-right-click-*, D1005).
 */

import { MENU_SEPARATOR, type MenuCommand, type MenuEntry, type MenuSeparator } from "@dashios/ui";
import type { WindowActions } from "../../../src/shared/file-browser/context.ts";
import type { Operations } from "../../../src/shared/file-browser/operations.ts";
import type { FilesStore } from "../../../src/shared/file-browser/store.ts";
import type { FilesState } from "../../../src/shared/file-browser/store-state.ts";
import { type FileItem, mayOpen, type OpenWithApp } from "../../../src/shared/files/index.ts";
import { MENU_GLYPHS as G } from "./menu-glyphs.ts";
import { KEYS } from "./shortcuts.ts";

interface Deps {
  store: FilesStore;
  ops: Operations;
  actions: WindowActions;
}

/** Open With's rows (D1759): the default app, marked, then the others by name, and Other… for today's sheet. */
export function openWithRows(apps: readonly OpenWithApp[] | null, open: (app: OpenWithApp) => void, other: () => void): (MenuCommand | MenuSeparator)[] {
  const sorted = [...(apps ?? [])].sort((a, b) => Number(b.isDefault === true) - Number(a.isDefault === true) || a.name.localeCompare(b.name));
  const rows: MenuCommand[] = sorted.map((app) => ({ label: app.isDefault ? `${app.name} (default)` : app.name, icon: app.icon, onPress: () => open(app) }));
  return [...rows, ...(rows.length > 0 ? [MENU_SEPARATOR] : []), { label: "Other…", onPress: other }];
}

/** The menu for a right-click on `items` (the selection); `apps`, Open With's for one file (null while looked for). */
export function itemMenu({ store, ops, actions }: Deps, items: readonly FileItem[], apps: readonly OpenWithApp[] | null = null): MenuEntry[] {
  const state = store.getSnapshot();
  const only = items.length === 1 ? (items[0] as FileItem) : null;
  const inTrash = state.location.kind === "trash" || only?.path.startsWith(`${store.env.trash.files}/`);
  const paths = items.map((item) => item.path);
  if (inTrash) {
    return [
      ...(state.location.kind === "trash" ? [{ label: "Put Back", glyph: G.putBack, onPress: () => void ops.putBack(items) }] : []),
      { label: "Open", glyph: G.open, keys: KEYS.open, onPress: () => store.openSelection(), disabled: only === null || !mayOpen(only).ok },
      { label: "Details", glyph: G.info, keys: KEYS.info, onPress: () => only && actions.info(only.path), disabled: only === null },
      MENU_SEPARATOR,
      ...(state.location.kind === "trash"
        ? [{ label: "Delete Immediately…", glyph: G.trash, onPress: () => actions.confirmDelete(paths), destructive: true }]
        : []),
    ];
  }
  const writable = ops.writable;
  const fromList = state.found !== null || state.location.kind === "recents";
  const into = only?.kind === "folder" ? only.path : null;
  return [
    { label: "Open", glyph: G.open, keys: KEYS.open, onPress: () => store.openSelection(), disabled: items.some((item) => !mayOpen(item).ok) },
    {
      label: "Open With",
      glyph: G.openWith,
      items: openWithRows(
        apps,
        (app) => only && void ops.openWith(app, only),
        () => only && actions.openWith(only.path),
      ),
      disabled: only === null || only.kind !== "file" || !mayOpen(only).ok,
    },
    ...(fromList ? [{ label: "Show in Folder", glyph: G.folder, onPress: () => only && store.reveal(only), disabled: only === null }] : []),
    MENU_SEPARATOR,
    { label: "Details", glyph: G.info, keys: KEYS.info, onPress: () => only && actions.info(only.path), disabled: only === null },
    { label: "Rename", glyph: G.rename, onPress: () => only && actions.rename(only.path), disabled: only === null || (!writable && !fromList) },
    { label: "Duplicate", glyph: G.duplicate, keys: KEYS.duplicate, onPress: () => void ops.duplicateSelection(), disabled: !writable && !fromList },
    // Without zip or bsdtar there is no Compress, rather than a row that names a package.
    ...(ops.canCompress ? [{ label: "Make archive", glyph: G.compress, onPress: () => void ops.compress(items) }] : []),
    MENU_SEPARATOR,
    { label: "Cut", glyph: G.cut, keys: KEYS.cut, onPress: () => ops.cut(items) },
    { label: "Copy", glyph: G.duplicate, keys: KEYS.copy, onPress: () => ops.copy(items) },
    // On one folder, Paste goes into it, as a drop on it does; on anything else, into the folder shown.
    into
      ? { label: "Paste", glyph: G.paste, keys: KEYS.paste, onPress: () => void ops.paste(into), disabled: !ops.writableInto(into) }
      : { label: "Paste", glyph: G.paste, keys: KEYS.paste, onPress: () => void ops.paste(), disabled: !writable },
    MENU_SEPARATOR,
    { label: "Move to Trash", glyph: G.trash, keys: KEYS.trash, onPress: () => void ops.trash(items), destructive: true },
  ];
}

/** The menu for a right-click on empty space. */
export function backgroundMenu({ store, ops, actions }: Deps): MenuEntry[] {
  const state = store.getSnapshot();
  if (state.location.kind === "trash") {
    return [
      { label: "Empty Trash…", onPress: () => actions.confirmEmptyTrash(), disabled: state.items.length === 0, destructive: true },
      MENU_SEPARATOR,
      { label: "Select All", keys: KEYS.selectAll, onPress: () => store.selectAll() },
    ];
  }
  const writable = ops.writable;
  return [
    { label: "New Folder", keys: KEYS.newFolder, onPress: () => actions.newFolder(), disabled: !writable },
    MENU_SEPARATOR,
    { label: "Paste", keys: KEYS.paste, onPress: () => void ops.paste(), disabled: !writable },
    { label: "Select All", keys: KEYS.selectAll, onPress: () => store.selectAll() },
    MENU_SEPARATOR,
    { label: "Show Hidden Files", keys: KEYS.hidden, onPress: () => store.toggleHidden(), checked: state.showHidden },
    { label: "View as Icons", keys: KEYS.viewIcons, onPress: () => store.setView("icons"), checked: state.view === "icons" },
    { label: "View as List", keys: KEYS.viewList, onPress: () => store.setView("list"), checked: state.view === "list" },
    MENU_SEPARATOR,
    { label: "Refresh", keys: KEYS.refresh, onPress: () => store.reload() },
  ];
}

/** The toolbar's "…" menu: things about the window rather than an item. */
export function actionMenu({ store, ops, actions }: Deps): MenuEntry[] {
  const state = store.getSnapshot();
  const writable = ops.writable;
  const sorts = [
    ["name", "Name"],
    ["modified", "Date Modified"],
    ["size", "Size"],
    ["kind", "Kind"],
  ] as const;
  return [
    { label: "New Folder", keys: KEYS.newFolder, onPress: () => actions.newFolder(), disabled: !writable },
    { label: "Go to Folder…", keys: KEYS.goToFolder, onPress: () => actions.goToFolder() },
    MENU_SEPARATOR,
    { label: "Paste", keys: KEYS.paste, onPress: () => void ops.paste(), disabled: !writable },
    { label: "Select All", keys: KEYS.selectAll, onPress: () => store.selectAll() },
    MENU_SEPARATOR,
    { label: "Show Hidden Files", keys: KEYS.hidden, onPress: () => store.toggleHidden(), checked: state.showHidden },
    MENU_SEPARATOR,
    ...sorts.map(([key, title]) => ({
      label: `Sort by ${title}`,
      checked: store.effectiveSort()?.key === key,
      onPress: () => store.setSort({ key, ascending: key === state.sort.key ? state.sort.ascending : key === "name" || key === "kind" }),
    })),
    { label: "Reverse Order", checked: !(store.effectiveSort() ?? state.sort).ascending, onPress: () => store.reverseSort() },
    ...(state.location.kind === "trash"
      ? [MENU_SEPARATOR, { label: "Empty Trash…", onPress: () => actions.confirmEmptyTrash(), disabled: state.items.length === 0, destructive: true }]
      : []),
  ];
}

type Volume = FilesState["volumes"][number];

/**
 * A drive's right-click menu in the sidebar, the rail's too (D1756): Open (mounting it first, as a click does), Open in
 * New Window, Details, Copy Path, and Eject, which the rail has no button for. What needs it mounted waits for that.
 */
export function volumeMenu({ store, ops, actions }: Deps, volume: Volume): MenuEntry[] {
  const at = volume.mountPoint;
  return [
    { label: "Open", onPress: () => (at ? store.go({ kind: "folder", path: at }) : void ops.mountVolume(volume)) },
    { label: "Open in New Window", onPress: () => at && actions.newWindow?.(at), disabled: at === null || !actions.newWindow },
    MENU_SEPARATOR,
    { label: "Details", keys: KEYS.info, onPress: () => at && actions.info(at), disabled: at === null },
    { label: "Copy Path", onPress: () => at && actions.copyText?.(at), disabled: at === null || !actions.copyText },
    MENU_SEPARATOR,
    { label: "Eject", onPress: () => void ops.ejectVolume(volume), disabled: !volume.ejectable },
  ];
}
