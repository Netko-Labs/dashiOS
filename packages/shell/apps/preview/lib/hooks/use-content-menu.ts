/**
 * The right-click menus on the picture, a PDF page and selected text: what
 * each row does here (content-menu.ts lists them). The window's commands do
 * the work; this only points each row at the right one.
 */

import type { MenuEntry } from "@dashi/ui";
import { canBeWallpaper } from "../../../../src/shared/settings/index.ts";
import * as commands from "../commands.ts";
import { type ContentTarget, contentMenuItems } from "../content-menu.ts";
import type { DocumentView } from "../document.ts";
import type { Snapshot } from "../snapshot.ts";
import type { WindowCommands } from "./use-actions.ts";
import type { Chrome } from "./use-chrome.ts";

export interface ContentMenuInput {
  snap: Snapshot;
  doc: DocumentView;
  chrome: Pick<Chrome, "setSheet" | "setMenu">;
  commands: Pick<WindowCommands, "actions" | "hooks" | "formats">;
  canCopy: boolean;
}

export interface ContentMenu {
  /** The rows of the menu on `target`. */
  items(target: ContentTarget): MenuEntry[];
  /** Opens the menu on `target` at a point in the window. */
  open(target: ContentTarget, at: { x: number; y: number }): void;
}

export function useContentMenu({ snap, doc, chrome, commands: window, canCopy }: ContentMenuInput): ContentMenu {
  const { actions, hooks } = window;
  const items = (target: ContentTarget): MenuEntry[] =>
    contentMenuItems(
      target,
      {
        copy: actions.copy,
        showInFiles: actions.showInFiles,
        exportFile: actions.exportFile,
        setWallpaper: () => commands.setWallpaper(hooks, snap),
        info: actions.info,
        copyPage: (page) => void commands.copy(hooks, snap, null, page),
        rotate: actions.rotate,
        goToPage: () => chrome.setSheet({ kind: "go-to-page" }),
        selectAll: actions.selectAll,
        searchWeb: () => void commands.searchWeb(hooks, doc.copyText),
      },
      {
        canCopy,
        canExport: window.formats.length > 0,
        canTurn: snap.canTurn,
        canBeWallpaper: snap.kind === "image" && snap.path !== null && canBeWallpaper(snap.path),
      },
    );
  return { items, open: (target, at) => chrome.setMenu({ ...at, target }) };
}
