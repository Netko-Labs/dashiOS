/**
 * Preview's menus in the menu bar (the kit's `useAppMenus`), after the Mac's
 * Preview: File (open, the recent files, open with, show in Files, export,
 * print, info, trash), Edit (copy, select all, copy the path), View (zoom,
 * the sidebar), Tools (rotate), and Go (the folder's pictures, or a PDF's
 * pages). The ❖ shortcuts are real: the shell matches a ❖ chord against the
 * focused app's enabled rows (app-menus/shortcut.ts), so a row that cannot
 * run now has no key either. Rows that show a bare key (← →) say what the
 * window's own keys do (keys.ts). The menu bar has no submenus yet, so
 * Open Recent is a run of rows under Open…. Move to Trash is ❖⌫, which the
 * keymap offers to the app's row first (app-menus/lib/reserved.ts), and it
 * acts at once with Undo (PA-1, PA-2).
 */

import { basename, dirname } from "node:path";
import { enabledIds, type MenuItemSpec, type MenuSpec } from "../../kit/index.ts";

/** Each row's key, one table: the menu bar shows it and so do the "…" menu's rows (UI-17), so the two never differ. */
export const KEYS = {
  open: "❖O",
  export: "⇧❖E",
  print: "❖P",
  info: "❖I",
  trash: "❖⌫",
  copy: "❖C",
  "select-all": "❖A",
  "copy-path": "⇧❖C",
  actual: "❖0",
  fit: "❖9",
  "zoom-in": "❖=",
  "zoom-out": "❖-",
  "rotate-left": "❖L",
  "rotate-right": "❖R",
  previous: "←",
  next: "→",
} as const;

export interface PreviewMenuContext {
  /** A file is open. */
  hasFile: boolean;
  /** Something is on screen to look at. */
  hasPicture: boolean;
  isPdf: boolean;
  /** It can be rotated. */
  canTurn: boolean;
  canPrevious: boolean;
  canNext: boolean;
  /** The system clipboard can be written (the kit's clipboard). */
  canCopy: boolean;
  /** Text is selected in the PDF. */
  hasSelection: boolean;
  canExport: boolean;
  canPrint: boolean;
  /** The page strip is showing. */
  sidebar: boolean;
  /** The recent files, newest first (paths). */
  recents: readonly string[];
  /** A sheet or a menu holds the window: nothing is chosen under it. */
  blocked: boolean;
  actions: {
    /** Asks for a file to open (the desktop's file chooser). */
    open(): void;
    openRecent(path: string): void;
    clearRecents(): void;
    openWith(): void;
    showInFiles(): void;
    exportFile(): void;
    print(): void;
    info(): void;
    trash(): void;
    copy(): void;
    selectAll(): void;
    copyPath(): void;
    actualSize(): void;
    zoomIn(): void;
    zoomOut(): void;
    zoomToFit(): void;
    zoomToWidth(): void;
    toggleSidebar(): void;
    rotate(direction: 1 | -1): void;
    step(delta: 1 | -1): void;
  };
}

/** How many recent files File lists. */
export const RECENT_ROWS = 5;

// Control characters and the bidi overrides that could make a label read as another; the menus channel refuses them.
const UNSAFE = /[\p{Cc}‪-‮⁦-⁩]/gu;

/** A recent file's row label: its name, and its folder's name when two have the same name; never more than a menu takes. */
export function recentLabels(paths: readonly string[]): string[] {
  const names = paths.map((path) => basename(path));
  return paths.map((path, index) => {
    const name = names[index] as string;
    const twin = names.some((other, at) => at !== index && other === name);
    const label = (twin ? `${name} — ${basename(dirname(path))}` : name).replace(UNSAFE, "?").trim() || "Untitled";
    return [...label].length > 78 ? `${[...label].slice(0, 77).join("")}…` : label;
  });
}

/** The menu bar's menus, as rows. */
function menuSpecs(context: PreviewMenuContext, recentRows: MenuItemSpec[]): MenuSpec[] {
  const { blocked, hasFile, hasPicture, isPdf } = context;
  const open = hasFile && !blocked;
  const seeing = hasPicture && !blocked;
  const unit = isPdf ? "Page" : "Image";
  return [
    {
      id: "file",
      items: [
        { id: "open", label: "Open…", shortcut: KEYS.open, enabled: !blocked },
        // The recent files in a submenu, Clear Recents under a line (v10 menus, mockup 7).
        {
          id: "open-recent",
          label: "Open Recent",
          enabled: !blocked && recentRows.length > 0,
          items: [...recentRows, { type: "separator" }, { id: "clear-recents", label: "Clear Recents", enabled: recentRows.length > 0 }],
        },
        { type: "separator" },
        { id: "open-with", label: "Open With…", enabled: open },
        { id: "show-in-files", label: "Show in Files", enabled: open },
        { type: "separator" },
        { id: "export", label: "Export…", shortcut: KEYS.export, enabled: context.canExport && seeing },
        { id: "print", label: "Print…", shortcut: KEYS.print, enabled: context.canPrint && seeing },
        { type: "separator" },
        { id: "info", label: "Details", shortcut: KEYS.info, enabled: seeing },
        { type: "separator" },
        { id: "trash", label: "Move to Trash", shortcut: KEYS.trash, enabled: open, destructive: true },
      ],
    },
    {
      id: "edit",
      items: [
        { id: "copy", label: "Copy", shortcut: KEYS.copy, enabled: seeing && context.canCopy },
        { id: "select-all", label: "Select All", shortcut: KEYS["select-all"], enabled: seeing && isPdf },
        { type: "separator" },
        { id: "copy-path", label: "Copy Path", shortcut: KEYS["copy-path"], enabled: open && context.canCopy },
      ],
    },
    {
      id: "view",
      items: [
        { id: "sidebar", label: "Sidebar", checked: context.sidebar, enabled: open },
        { type: "separator" },
        { id: "actual", label: "Actual Size", shortcut: KEYS.actual, enabled: seeing },
        { id: "fit", label: "Zoom to Fit", shortcut: KEYS.fit, enabled: seeing },
        ...(isPdf ? ([{ id: "fit-width", label: "Zoom to Width", enabled: seeing }] as MenuItemSpec[]) : []),
        { id: "zoom-in", label: "Zoom In", shortcut: KEYS["zoom-in"], enabled: seeing },
        { id: "zoom-out", label: "Zoom Out", shortcut: KEYS["zoom-out"], enabled: seeing },
      ],
    },
    {
      id: "tools",
      title: "Tools",
      items: [
        { id: "rotate-left", label: "Rotate Left", shortcut: KEYS["rotate-left"], enabled: context.canTurn && seeing },
        { id: "rotate-right", label: "Rotate Right", shortcut: KEYS["rotate-right"], enabled: context.canTurn && seeing },
      ],
    },
    {
      id: "go",
      title: "Go",
      items: [
        { id: "previous", label: `Previous ${unit}`, shortcut: KEYS.previous, enabled: context.canPrevious && !blocked },
        { id: "next", label: `Next ${unit}`, shortcut: KEYS.next, enabled: context.canNext && !blocked },
      ],
    },
  ];
}

/** What each row with one plain action does, by its id. */
function actionsById(actions: PreviewMenuContext["actions"]): Readonly<Record<string, () => void>> {
  return {
    open: actions.open,
    "clear-recents": actions.clearRecents,
    "open-with": actions.openWith,
    "show-in-files": actions.showInFiles,
    export: actions.exportFile,
    print: actions.print,
    info: actions.info,
    trash: actions.trash,
    copy: actions.copy,
    "select-all": actions.selectAll,
    "copy-path": actions.copyPath,
    sidebar: actions.toggleSidebar,
    actual: actions.actualSize,
    fit: actions.zoomToFit,
    "fit-width": actions.zoomToWidth,
    "zoom-in": actions.zoomIn,
    "zoom-out": actions.zoomOut,
    "rotate-left": () => actions.rotate(-1),
    "rotate-right": () => actions.rotate(1),
    previous: () => actions.step(-1),
    next: () => actions.step(1),
  };
}

/** The menus, and what choosing each row does. */
export function previewMenus(context: PreviewMenuContext): { menus: MenuSpec[]; run: (id: string) => void } {
  const { actions, blocked } = context;
  const recents = context.recents.slice(0, RECENT_ROWS);
  const recentRows: MenuItemSpec[] = recentLabels(recents).map((label, index) => ({ id: `recent-${index}`, label, enabled: !blocked }));

  const menus = menuSpecs(context, recentRows);
  const simple = actionsById(actions);
  const run = (id: string): void => {
    if (!enabledIds(menus).has(id)) return;
    const recent = /^recent-(\d)$/.exec(id);
    if (recent) {
      const path = recents[Number(recent[1])];
      if (path) actions.openRecent(path);
      return;
    }
    simple[id]?.();
  };
  return { menus, run };
}
