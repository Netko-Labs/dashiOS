/**
 * The right-click menus on what Preview shows (the approved menus, 18 Dec):
 * a picture's (Copy Image, Open With ▸, Show in Files, Export…, Set as
 * Wallpaper, Details), a PDF page's (Copy Page, Rotate Left and Right, Go to
 * Page…) and selected text's (Copy, Select All, Search the Web). Each row
 * with a key hint is the menu bar's row with that key. Pure: the window
 * does what each row says (use-actions.ts).
 */

import { MENU_SEPARATOR, type MenuEntry } from "@dashi/ui";
import { KEYS } from "./menus.ts";

/** What was right-clicked, and where the menu opens: a picture, a PDF's page (its number), or the selected text. */
export type ContentTarget = { kind: "picture" } | { kind: "page"; page: number } | { kind: "text" };

export interface ContentMenuActions {
  copy(): void;
  showInFiles(): void;
  exportFile(): void;
  setWallpaper(): void;
  info(): void;
  copyPage(page: number): void;
  rotate(direction: 1 | -1): void;
  goToPage(): void;
  selectAll(): void;
  searchWeb(): void;
}

export interface ContentMenuState {
  canCopy: boolean;
  canExport: boolean;
  canTurn: boolean;
  /** The picture can be a wallpaper (a PNG, JPEG or WebP on disk). */
  canBeWallpaper: boolean;
}

function pictureItems(actions: ContentMenuActions, can: ContentMenuState): MenuEntry[] {
  return [
    { label: "Copy Image", keys: KEYS.copy, disabled: !can.canCopy, onPress: actions.copy },
    MENU_SEPARATOR,
    // Open With ▸ waits for the kit's submenu rows (v10/menu-kit).
    { label: "Show in Files", onPress: actions.showInFiles },
    { label: "Export…", keys: KEYS.export, disabled: !can.canExport, onPress: actions.exportFile },
    MENU_SEPARATOR,
    { label: "Set as Wallpaper", disabled: !can.canBeWallpaper, onPress: actions.setWallpaper },
    { label: "Details", keys: KEYS.info, onPress: actions.info },
  ];
}

export function contentMenuItems(target: ContentTarget, actions: ContentMenuActions, can: ContentMenuState): MenuEntry[] {
  if (target.kind === "picture") return pictureItems(actions, can);
  if (target.kind === "page") {
    const { page } = target;
    return [
      { label: "Copy Page", disabled: !can.canCopy, onPress: () => actions.copyPage(page) },
      MENU_SEPARATOR,
      { label: "Rotate Left", keys: KEYS["rotate-left"], disabled: !can.canTurn, onPress: () => actions.rotate(-1) },
      { label: "Rotate Right", keys: KEYS["rotate-right"], disabled: !can.canTurn, onPress: () => actions.rotate(1) },
      MENU_SEPARATOR,
      { label: "Go to Page…", onPress: actions.goToPage },
    ];
  }
  return [
    { label: "Copy", keys: KEYS.copy, disabled: !can.canCopy, onPress: actions.copy },
    { label: "Select All", keys: KEYS["select-all"], onPress: actions.selectAll },
    MENU_SEPARATOR,
    { label: "Search the Web", onPress: actions.searchWeb },
  ];
}

/** Search the Web's address: the words, on the launcher's own search (DuckDuckGo), at most a sentence or two of them. */
export function searchUrl(text: string): string {
  const words = text.replace(/\s+/g, " ").trim().slice(0, 500);
  return `https://duckduckgo.com/?q=${encodeURIComponent(words)}`;
}
