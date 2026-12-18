/**
 * What each menu holds, as data: pure functions from the desktop's state
 * (the focused window, the windows, what is installed) to rows. A row says
 * what it does as a `MenuAction`, never as a callback, so menus can be
 * tested, listed for agents, and carried out in one place (actions.ts). A
 * row without an action is disabled.
 */

import type { CompositorWindow } from "../compositor/index.ts";
import { type Arrange, screenFor, type Tile } from "../layout.ts";
import type { AppMenu, AppMenuRow, PublishedMenus } from "../shared/app-menus/index.ts";
import { sameApp } from "../shortcuts.ts";
import type { AppMenuKey, BarMenuId, EditCommand, MenuAction, MenuContext, MenuEntry, MenuId, WindowMenu } from "./types.ts";

/** The titles after the Dashi menu and the app's name, left to right. */
export const BAR_MENUS: ReadonlyArray<{ id: BarMenuId; title: string }> = [
  { id: "file", title: "File" },
  { id: "edit", title: "Edit" },
  { id: "view", title: "View" },
  { id: "window", title: "Window" },
  { id: "help", title: "Help" },
];

const SEPARATOR: MenuEntry = { kind: "separator" };

const item = (label: string, action: MenuAction | null, keys?: string): MenuEntry => ({ kind: "item", label, keys, action });

const dashiMenu = (): MenuEntry[] => [
  item("About This Computer", { kind: "about-dashi" }),
  SEPARATOR,
  // The launcher, so the pointer finds it too; its key is shown, so it is learned.
  item("Search…", { kind: "search" }, "❖Space"),
  item("Settings…", { kind: "settings" }, "❖,"),
  SEPARATOR,
  item("Force Quit…", { kind: "force-quit" }, "⌥❖Esc"),
  SEPARATOR,
  item("Sleep", { kind: "sleep" }),
  item("Restart…", { kind: "power", what: "restart" }),
  item("Shut Down…", { kind: "power", what: "shutdown" }),
  SEPARATOR,
  item("Lock Screen", { kind: "lock" }, "⌃❖Q"),
  item("Log Out…", { kind: "power", what: "logout" }),
];

/** Windows of other apps that are on screen: what Hide Others would hide. */
const othersOnScreen = (ctx: MenuContext): boolean =>
  ctx.focused !== null && ctx.windows.some((window) => window.state === "normal" && !sameApp(window, ctx.focused as CompositorWindow));

const appMenu = (ctx: MenuContext): MenuEntry[] => {
  const focused = ctx.focused;
  const name = ctx.appName;
  const hidden = ctx.windows.some((window) => window.state === "hidden");
  // Rows the app adds to its menu ("Settings…") go under About, as on a Mac.
  const own = ctx.app ? appRows(ctx.app, "app") : [];
  return [
    item(`About ${name}`, focused && { kind: "about-app", appId: focused.appId, name, pid: focused.pid }),
    SEPARATOR,
    ...(own.length > 0 ? [...own, SEPARATOR] : []),
    item(`Hide ${name}`, focused && { kind: "hide-app", window: focused.id }, "❖H"),
    item("Hide Others", focused && othersOnScreen(ctx) ? { kind: "hide-others", window: focused.id } : null),
    item("Show All", hidden ? { kind: "show-all", window: focused?.id ?? null } : null),
    SEPARATOR,
    item(`Quit ${name}`, focused && { kind: "quit-app", window: focused.id }, "❖Q"),
  ];
};

const fileMenu = (ctx: MenuContext): MenuEntry[] => [
  item("New Window", ctx.focused && ctx.canLaunch ? { kind: "new-window", appId: ctx.focused.appId } : null, "❖N"),
  SEPARATOR,
  item("Close Window", ctx.focused && { kind: "close-window", window: ctx.focused.id }, "❖W"),
];

// Each row types the app's own chord into the focused window (actions.ts).
const editItem = (ctx: MenuContext, label: string, command: EditCommand, keys: string): MenuEntry =>
  item(label, ctx.focused && { kind: "edit", window: ctx.focused.id, command }, keys);

const editMenu = (ctx: MenuContext): MenuEntry[] => [
  editItem(ctx, "Undo", "undo", "❖Z"),
  editItem(ctx, "Redo", "redo", "⇧❖Z"),
  SEPARATOR,
  editItem(ctx, "Cut", "cut", "❖X"),
  editItem(ctx, "Copy", "copy", "❖C"),
  editItem(ctx, "Paste", "paste", "❖V"),
  editItem(ctx, "Select All", "select-all", "❖A"),
  SEPARATOR,
  editItem(ctx, "Find…", "find", "❖F"),
];

const fullScreenItem = (ctx: MenuContext): MenuEntry =>
  item(ctx.focused?.fullscreen ? "Exit Full Screen" : "Enter Full Screen", ctx.focused && { kind: "fullscreen", window: ctx.focused.id }, "⌃❖F");

const viewMenu = (ctx: MenuContext): MenuEntry[] => [fullScreenItem(ctx)];

/** The app published menus but no View of its own: Dashi's View is gone from the bar, so Full Screen moves to Window. */
const lacksViewMenu = (ctx: MenuContext): boolean => !!ctx.app && !ctx.app.menus.some((menu) => menu.id === "view" && menu.items.length > 0);

/** The focused app's windows in a steady order (not the stacking order). */
export function appWindows(ctx: MenuContext): CompositorWindow[] {
  const focused = ctx.focused;
  if (!focused) return [];
  return ctx.windows.filter((window) => sameApp(window, focused)).sort((a, b) => a.id - b.id);
}

/** The tiles the Window menu offers, with their keys: a quarter is a half, then an arrow at right angles (tiling.ts). */
const TILE_ITEMS: ReadonlyArray<[string, Tile, string]> = [
  ["Left Half", "left", "⌃❖←"],
  ["Right Half", "right", "⌃❖→"],
  ["Top Half", "top", "⌃❖↑"],
  ["Bottom Half", "bottom", "⌃❖↓"],
  ["Top Left Quarter", "top-left", "⌃❖← ↑"],
  ["Top Right Quarter", "top-right", "⌃❖→ ↑"],
  ["Bottom Left Quarter", "bottom-left", "⌃❖← ↓"],
  ["Bottom Right Quarter", "bottom-right", "⌃❖→ ↓"],
];

/**
 * The rows that arrange the focused window: Fill and Center, the tiles, and
 * Back to Previous Size, which is there only when the window is arranged
 * (a full-screen window is arranged by none of them). The tile the window
 * is in is checked.
 */
function arrangeItems(ctx: MenuContext): { top: MenuEntry[]; tiles: MenuEntry[]; back: MenuEntry } {
  const focused = ctx.focused;
  const window = focused && focused.state === "normal" && !focused.fullscreen ? focused.id : null;
  const arrangement = ctx.arrangement ?? null;
  const row = (label: string, to: Arrange, keys: string): MenuEntry => ({
    kind: "item",
    label,
    keys,
    ...(to === arrangement ? { checked: true } : {}),
    action: window === null ? null : { kind: "tile", window, tile: to },
  });
  return {
    top: [row("Fill", "fill", "⌃❖↩"), row("Center", "center", "⌃❖C")],
    tiles: TILE_ITEMS.map(([label, tile, keys]) => row(label, tile, keys)),
    back: item("Back to Previous Size", window !== null && arrangement !== null ? { kind: "tile", window, tile: "restore" } : null, "⌃❖R"),
  };
}

/** Desktops a screen's row holds, and all screens' together; as many as the compositor allows (spaces/model.ts `MAX_SPACES`, `MAX_ALL_SPACES`). */
const MOST_DESKTOPS = 16;
const MOST_ALL_DESKTOPS = 64;

/** "Move to" a Desktop by its name, for every Desktop but the window's own and full-screen ones, and a new one; none for a full-screen window on its own. */
const moveToItems = (ctx: MenuContext): MenuEntry[] => {
  const { focused, desktops } = ctx;
  if (!focused || !desktops || desktops.labels.length === 0) return [];
  const fullscreen = desktops.fullscreen ?? [];
  if (fullscreen.includes(focused.id)) return [];
  const own = focused.space ?? desktops.current;
  const others = desktops.labels.flatMap((label, space) =>
    space === own || (fullscreen[space] ?? null) !== null ? [] : [item(`Move to ${label}`, { kind: "move-to-space", window: focused.id, space })],
  );
  // A new Desktop goes at the end of the window's own screen's row (D1712): that row has to have room.
  const row = desktops.rows?.find((each) => each.spaces.includes(own));
  const room = (row?.spaces.length ?? desktops.labels.length) < MOST_DESKTOPS && desktops.labels.length < MOST_ALL_DESKTOPS;
  const where = row?.screen ? { screen: row.screen } : {};
  const fresh = room ? [item("Move to New Desktop", { kind: "move-to-space", window: focused.id, space: "new", ...where })] : [];
  return [SEPARATOR, ...others, ...fresh];
};

/**
 * "Move to" each other screen, by the name Displays gives it ("Built-in
 * Display", "SAMSUNG"), with two screens or more; none for a full-screen
 * window. The window keeps its place there, and its tile.
 */
const screenItems = (ctx: MenuContext): MenuEntry[] => {
  const { focused, screens = [] } = ctx;
  if (!focused?.frame || focused.state !== "normal" || focused.fullscreen || screens.length < 2) return [];
  const own = screenFor(focused.frame, screens);
  const rows = screens.flatMap((screen) =>
    screen === own ? [] : [item(`Move to ${screen.label}`, { kind: "move-to-screen", window: focused.id, screen: screen.name })],
  );
  return rows.length > 0 ? [SEPARATOR, ...rows] : [];
};

const windowLabel = (window: CompositorWindow, ctx: MenuContext): string => {
  const title = window.title.trim() || ctx.appName;
  return window.state === "normal" ? title : `${title} (${window.state})`;
};

const windowMenu = (ctx: MenuContext): MenuEntry[] => {
  const focused = ctx.focused;
  const listed = appWindows(ctx);
  const arrange = arrangeItems(ctx);
  return [
    item("Minimize", focused && { kind: "minimize", window: focused.id }, "❖M"),
    ...arrange.top,
    ...(lacksViewMenu(ctx) ? [fullScreenItem(ctx)] : []),
    SEPARATOR,
    ...arrange.tiles,
    SEPARATOR,
    arrange.back,
    ...screenItems(ctx),
    ...moveToItems(ctx),
    SEPARATOR,
    item("Bring All to Front", focused && { kind: "bring-to-front", window: focused.id }),
    ...(listed.length > 0 ? [SEPARATOR] : []),
    ...listed.map(
      (window): MenuEntry => ({
        kind: "item",
        label: windowLabel(window, ctx),
        checked: window.id === focused?.id,
        action: { kind: "focus", window: window.id },
      }),
    ),
  ];
};

const helpMenu = (ctx: MenuContext): MenuEntry[] => [
  item("Dashi Help", ctx.canOpenHelp ? { kind: "help" } : null),
  item("Keyboard Shortcuts", { kind: "shortcuts" }),
];

/** The rows of the app's menu `menuId`; empty when it has none. */
const appRows = (published: PublishedMenus, menuId: string): MenuEntry[] =>
  publishedRows(published.pid, published.menus.find((each) => each.id === menuId)?.items ?? [], true);

/** An app's rows as the bar's; a submenu's rows under its row, disabled with it (`usable` false). */
function publishedRows(pid: number, rows: readonly AppMenuRow[], usable: boolean): MenuEntry[] {
  return rows.map((row): MenuEntry => {
    if (row.kind === "separator") return SEPARATOR;
    const enabled = usable && row.enabled;
    return {
      kind: "item",
      label: row.label,
      ...(row.shortcut === undefined || row.items ? {} : { keys: row.shortcut }),
      ...(row.checked === undefined ? {} : { checked: row.checked }),
      ...(row.destructive ? { destructive: true as const } : {}),
      action: enabled && !row.items ? { kind: "app-item", pid, id: row.id, ...(row.agents === false ? { personOnly: true as const } : {}) } : null,
      ...(row.items ? { items: publishedRows(pid, row.items, enabled) } : {}),
    };
  });
}

const appKey = (menu: AppMenu): AppMenuKey => `app:${menu.id}`;

/**
 * The titles after the app's name. An app that published menus owns them, as
 * a Mac app does: its menus in its order (a `file`, `edit`, or `view` one in
 * place of Dashi's), and none of Dashi's generic ones; Window and Help stay.
 */
export function barMenus(app: PublishedMenus | null | undefined): ReadonlyArray<{ id: BarMenuId; title: string }> {
  if (!app) return BAR_MENUS;
  const own = app.menus.filter((menu) => menu.id !== "app" && menu.items.length > 0).map((menu) => ({ id: appKey(menu), title: menu.title }));
  return [...own, ...BAR_MENUS.filter((menu) => menu.id === "window" || menu.id === "help")];
}

export function buildMenu(id: BarMenuId, ctx: MenuContext): MenuEntry[] {
  if (id.startsWith("app:")) {
    const rows = ctx.app ? appRows(ctx.app, id.slice(4)) : [];
    // As on a Mac, the system's Full Screen row ends an app's own View menu, so it is there in every app.
    return id === "app:view" && rows.length > 0 ? [...rows, SEPARATOR, fullScreenItem(ctx)] : rows;
  }
  switch (id as MenuId) {
    case "dashi":
      return dashiMenu();
    case "app":
      return appMenu(ctx);
    case "file":
      return fileMenu(ctx);
    case "edit":
      return editMenu(ctx);
    case "view":
      return viewMenu(ctx);
    case "window":
      return windowMenu(ctx);
    case "help":
      return helpMenu(ctx);
  }
}

/** Every menu of the bar for `ctx`'s focused window, the Dashi menu aside: the app menu (titled with its name), then `barMenus`. */
export function windowMenus(ctx: MenuContext): WindowMenu[] {
  return [{ id: "app" as const, title: ctx.appName }, ...barMenus(ctx.app)].map((menu) => ({ ...menu, entries: buildMenu(menu.id, ctx) }));
}

/** Whether a row can be chosen. */
/** A row that can be lit: one with an action, or a submenu's with a row inside that can. */
export const isEnabled = (entry: MenuEntry<unknown>): boolean =>
  entry.kind === "item" && (entry.action !== null || (entry.items ?? []).some((row) => isEnabled(row)));

/**
 * The row an arrow key moves to from `from` (null: nothing highlighted),
 * skipping separators and disabled rows and wrapping around; null when
 * nothing can be chosen.
 */
export function stepHighlight(entries: readonly MenuEntry<unknown>[], from: number | null, direction: "up" | "down"): number | null {
  const count = entries.length;
  const delta = direction === "down" ? 1 : -1;
  let index = from ?? (direction === "down" ? -1 : count);
  for (let tried = 0; tried < count; tried++) {
    index = (index + delta + count) % count;
    const entry = entries[index];
    if (entry && isEnabled(entry)) return index;
  }
  return null;
}
