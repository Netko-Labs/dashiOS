/**
 * A tab's right-click menu, as state: where it is open and on which tab, the
 * tab being renamed in place, and what each row does (tab-menu.ts lists them).
 * Duplicate Tab and Move Tab to New Window start where that tab's shell is,
 * on this machine; the closing rows ask first when a program runs.
 */

import { hostname } from "node:os";
import type { MenuEntry } from "@dashios/ui";
import { useRef, useState } from "react";
import { localFolder } from "../naming.ts";
import type { Sessions } from "../sessions.ts";
import { tabMenuItems } from "../tab-menu.ts";
import { otherTabs, renameTab, type Tabs, tabsRight } from "../tabs.ts";
import type { Point } from "../views/terminal-overlay.tsx";
import type { Closing } from "./use-closing.ts";

export interface TabMenu {
  /** The menu while it is open: where, and its rows. */
  open: { at: Point; items: MenuEntry[] } | null;
  show(id: number, at: Point): void;
  hide(): void;
  /** The tab whose name is a field now (Rename), or null. */
  renaming: number | null;
  /** Return in the field: the tab takes the name (an empty one gives the tab back to what runs in it). */
  rename(id: number, name: string): void;
  /** Esc in the field: the name stays. */
  endRename(): void;
}

export interface TabMenuInput {
  tabs: Tabs;
  setTabs(change: (tabs: Tabs) => Tabs): void;
  sessions: Pick<Sessions, "open">;
  closing: Pick<Closing, "requestCloseTab" | "requestCloseTabs" | "requestMoveTab">;
  /** Where ❖T opens a tab: the front tab's folder. */
  here(): string | null;
  newWindow(folder: string | null): void;
  /** The grid takes the keyboard back. */
  refocus(): void;
}

export function useTabMenu({ tabs, setTabs, sessions, closing, here, newWindow, refocus }: TabMenuInput): TabMenu {
  const [at, setAt] = useState<{ id: number; point: Point } | null>(null);
  const [renaming, setRenamingState] = useState<number | null>(null);
  /** Set at once (state lags a render): closing the menu asks it whether Rename was the row chosen. */
  const renamingNow = useRef<number | null>(null);
  const setRenaming = (id: number | null): void => {
    renamingNow.current = id;
    setRenamingState(id);
  };
  const folderOf = (id: number): string | null => localFolder(tabs.list.find((tab) => tab.id === id)?.naming.folder, hostname());
  const items = at
    ? tabMenuItems(tabs, at.id, {
        newTab: () => sessions.open(here()),
        duplicate: (id) => {
          const given = tabs.list.find((tab) => tab.id === id)?.name ?? null;
          const copy = sessions.open(folderOf(id), null, id);
          if (copy !== null && given !== null) setTabs((now) => renameTab(now, copy, given));
        },
        rename: setRenaming,
        moveToNewWindow: (id) => {
          const folder = folderOf(id);
          closing.requestMoveTab(id, () => newWindow(folder));
        },
        close: closing.requestCloseTab,
        closeOthers: (id) => closing.requestCloseTabs(otherTabs(tabs, id), "others"),
        closeRight: (id) => closing.requestCloseTabs(tabsRight(tabs, id), "right"),
      })
    : [];
  return {
    open: at ? { at: at.point, items } : null,
    show: (id, point) => setAt({ id, point }),
    hide: () => {
      setAt(null);
      // The menu closes before its row runs: after it, the grid takes the keyboard back, unless Rename gave it to the tab's field.
      queueMicrotask(() => {
        if (renamingNow.current === null) refocus();
      });
    },
    renaming,
    rename: (id, name) => {
      setTabs((now) => renameTab(now, id, name));
      setRenaming(null);
      refocus();
    },
    endRename: () => {
      setRenaming(null);
      refocus();
    },
  };
}
