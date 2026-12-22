/**
 * What the rest of the window asks of the window itself (context.ts): open a
 * sheet or a menu, rename in place, go to a folder. Also the menu bar's File,
 * Edit, View and Go, which are Files' own while it is in front, and Get Info
 * for the item `--info` names.
 */

import { useUndo } from "@dashios/ui";
import { useEffect, useMemo, useRef } from "react";
import type { WindowActions } from "../../../src/shared/file-browser/context.ts";
import { editText } from "../../../src/shared/file-browser/omnibox-view.tsx";
import type { Operations } from "../../../src/shared/file-browser/operations.ts";
import type { FilesStore } from "../../../src/shared/file-browser/store.ts";
import type { FilesState } from "../../../src/shared/file-browser/store-state.ts";
import { type FileItem, itemAt, mayOpen } from "../../../src/shared/files/index.ts";
import { type Clipboard, useAppMenus } from "../../kit/index.ts";
import { chooseMenu, menuSpecs } from "./appmenus.ts";
import type { Overlays } from "./use-overlays.ts";

export function useWindowActions({
  store,
  ops,
  state,
  overlays,
  setEditing,
  info,
  clipboard,
  newWindow,
}: {
  store: FilesStore;
  ops: Operations;
  state: FilesState;
  overlays: Overlays;
  /** The omnibox's text while it is being edited (null: the crumbs). */
  setEditing: (text: string | null) => void;
  /** `--info` (the file manager service's ShowItemProperties): the path to show Get Info for. */
  info?: string | undefined;
  clipboard?: Clipboard | undefined;
  /** Opens another Files window at a path (main.tsx: this program again). */
  newWindow?: ((path: string) => void) | undefined;
}): WindowActions {
  const { setSheet, setMenu, refocus } = overlays;
  const find = (path: string): FileItem | undefined => store.visible().find((item) => item.path === path);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `find` reads the store's latest list when called; the store is what changes
  const actions = useMemo<WindowActions>(
    () => ({
      // Renaming happens on the name itself (rename-field.tsx).
      rename: (path) => store.startRename(path),
      // An item not in the listing (a drive's mount point, from the sidebar) is read from the disk.
      info: (path) => {
        const item = find(path);
        if (item) setSheet({ kind: "info", item });
        else void itemAt(path, store.env.mime).then((found) => found && setSheet({ kind: "info", item: found }));
      },
      openWith: (path) => {
        const item = find(path);
        if (!item) return;
        setSheet({ kind: "open-with", item, apps: null });
        void ops.appsFor(item).then((apps) => setSheet((now) => (now?.kind === "open-with" && now.item.path === item.path ? { ...now, apps } : now)));
      },
      // "untitled folder" at once, its name a field (no sheet).
      newFolder: () => void ops.newFolder(),
      goToFolder: () => setEditing(editText(store.getSnapshot().location, store.env.home)),
      find: () => setEditing(store.getSnapshot().query),
      confirmEmptyTrash: () => setSheet({ kind: "empty-trash" }),
      confirmDelete: (paths) => setSheet({ kind: "delete", items: paths.flatMap((path) => find(path) ?? []) }),
      menu: (point, kind) => {
        if (kind === "background") return setMenu({ ...point, kind });
        // A file's Open With ▸ lists its apps: looked for as the menu opens.
        setMenu({ ...point, kind, apps: null });
        const [only, ...more] = store.selectedItems();
        if (!only || more.length > 0 || only.kind !== "file" || !mayOpen(only).ok) return;
        void ops.appsFor(only).then((apps) => setMenu((now) => (now?.kind === "item" && now.x === point.x && now.y === point.y ? { ...now, apps } : now)));
      },
      volumeMenu: (point, id) => setMenu({ ...point, kind: "volume", id }),
      ...(newWindow ? { newWindow } : {}),
      ...(clipboard ? { copyText: (text: string) => void clipboard.writeText(text) } : {}),
      refocus,
    }),
    [store, ops, refocus, clipboard, newWindow],
  );

  // Edit's Undo names the last write.
  const undo = useUndo(ops.undo);
  useAppMenus(menuSpecs(state, store, ops, undo), (id) => chooseMenu(id, store, ops, actions));

  const infoShown = useRef(info === undefined);
  // biome-ignore lint/correctness/useExhaustiveDependencies: waits for the listing; the sheet opens once
  useEffect(() => {
    if (infoShown.current || state.loading || info === undefined) return;
    infoShown.current = true;
    actions.info(info);
  }, [state.loading, state.items]);

  return actions;
}
