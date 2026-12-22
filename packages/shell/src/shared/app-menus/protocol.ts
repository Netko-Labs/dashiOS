/**
 * The menus channel between an app and the shell, `$XDG_RUNTIME_DIR/dashi-menus.sock`:
 * newline-delimited JSON, one message per line.
 *
 *   app → shell  {"type":"menus","menus":[{"id":"file","items":[{"id":"new","label":"New Note","shortcut":"❖N"}]}],"typing":true}
 *                {"type":"front"}                   (bring my window forward: it was handed what a second start would have opened)
 *   shell → app  {"type":"select","id":"new"}
 *                {"type":"quit"}                    (the app is quitting: its window's close request comes next)
 *                {"type":"stay"}                    (that quit is called off, a log out cancelled: take down what it asked)
 *                {"type":"error","message":"…"}     (the menus sent were refused; the last good ones stay)
 *                {"type":"open","args":["--tab","energy"]}  (opened again while it runs: what the new start would have been told)
 *                {"type":"keys","shown":true}       (❖ is held over its window: its controls wear their keys; false when let go)
 *
 * `keys` is the key layer (design.html UI-20, D1134): while the person holds
 * ❖ over the app's focused window the shell says `shown: true`, and `false`
 * when ❖ is let go; the app kit lays each control's key over it meanwhile.
 *
 * `open` hands a running app the arguments a second start would have had
 * (the battery menu opening Activity Monitor at an app's energy): at most
 * `LIMITS.openArgs` strings, each at most `LIMITS.openArg` characters. An app
 * reads them as it reads its own command line, and ignores what it doesn't know.
 *
 * `front` is the other way round: a second start handed its file to a
 * running window of the app (Preview's empty one) and left, so that window
 * asks to be brought forward, as the new one would have come up in front.
 * The shell brings forward a window of the process that asked, and only that.
 *
 * `typing` (optional) says a text field in the app's window has the
 * keyboard: then the text chords (❖A, ❖C, ❖X, ❖V, ❖Z, ⇧❖Z) go to the field,
 * as Ctrl chords, before the app's rows that show them (shortcut.ts
 * `TEXT_SHORTCUTS`), so ❖A in a rename field selects its text, not the files.
 * The app sends its menus again whenever it changes.
 *
 * Each "menus" message replaces everything the app published before; an
 * empty list takes its menus down. A menu with id `app` adds rows to the app
 * menu (under About); `file`, `edit`, and `view` take the place of Dashi's
 * own and may leave out their title; any other menu needs one. `dashi`,
 * `window`, and `help` stay the shell's. Rows are items (`id`, `label`,
 * optional `shortcut` written the Dashi way like "❖N", `enabled`, `checked`,
 * and `destructive`: the row destroys, its words in red's ink, as Move to
 * Trash is drawn: design.html "What the frames paint", D879, D1004) or
 * `{"type":"separator"}`; item ids are unique across all the menus, since
 * a selection names only the id. An item with `items` is a submenu's row
 * (Open Recent ▸): the bar opens its rows beside it, one level deep (a row in
 * them may not have `items`); it is never selected itself, and its rows
 * count towards the limits and share the ids' one namespace.
 *
 * What arrives is untrusted: unknown fields, wrong types, and anything over
 * the limits refuse the whole message.
 */

import { join } from "node:path";
import { isRecord } from "@dashios/schema";

export const MENUS_SOCKET = "dashi-menus.sock";

/** Where the shell listens; null without a runtime directory. */
export function menusSocketPath(env: Record<string, string | undefined> = process.env): string | null {
  const dir = env.XDG_RUNTIME_DIR;
  return dir ? join(dir, MENUS_SOCKET) : null;
}

export const LIMITS = {
  /** Bytes in one line; a longer one ends the connection. */
  line: 64 * 1024,
  /** Menus in one message, the `app` one included. */
  menus: 10,
  /** Rows in one menu, separators included. */
  rows: 60,
  /** Rows in all the menus together. */
  total: 300,
  /** Characters (code points) of an id, a label, a title, a shortcut. */
  id: 64,
  label: 80,
  title: 40,
  shortcut: 16,
  /** Arguments in one `open`, and characters in one argument. */
  openArgs: 16,
  openArg: 512,
} as const;

export type AppMenuItem = {
  kind: "item";
  id: string;
  label: string;
  /** Written the Dashi way ("⇧❖Z"); only shown, the app binds its own keys. */
  shortcut?: string;
  enabled: boolean;
  /** Present (true or false) puts a check gutter in the menu, as a set of choices has. */
  checked?: boolean;
  /** False: the person's alone; an agent's choose_menu_item is refused (the app has a tool that asks first, such as Packages' install). */
  agents?: false;
  /** It destroys (Move to Trash, Delete Forever…): its words in red's ink, white on the accent when lit (D1004). */
  destructive?: true;
  /** A submenu's row (Open Recent ▸): its child's rows, one level (no row in them has its own); it is never chosen itself. */
  items?: readonly AppMenuRow[];
};

export type AppMenuRow = AppMenuItem | { kind: "separator" };

export interface AppMenu {
  id: string;
  /** "" for the `app` menu: the bar shows the app's name there. */
  title: string;
  items: readonly AppMenuRow[];
}

/** What an app sends: rows as the kit writes them. */
export type MenuItemSpec =
  | {
      type?: "item";
      id: string;
      label: string;
      shortcut?: string;
      enabled?: boolean;
      checked?: boolean;
      agents?: boolean;
      destructive?: boolean;
      /** A submenu: its child's rows (no submenu among them). */
      items?: readonly MenuItemSpec[];
    }
  | { type: "separator" };

export interface MenuSpec {
  id: string;
  title?: string;
  items: readonly MenuItemSpec[];
}

export type ClientMessage = { type: "menus"; menus: AppMenu[]; typing?: boolean } | { type: "front" };
export type ShellMessage =
  | { type: "select"; id: string }
  | { type: "quit" }
  | { type: "stay" }
  | { type: "error"; message: string }
  | { type: "open"; args: string[] }
  | { type: "keys"; shown: boolean };

/** Whether `value` is arguments an `open` may carry. */
export function isOpenArgs(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= LIMITS.openArgs &&
    value.every((arg) => typeof arg === "string" && arg.length <= LIMITS.openArg && !arg.includes("\0"))
  );
}

/** The menus an app published, and which process it is. */
export interface PublishedMenus {
  pid: number;
  menus: readonly AppMenu[];
  /** A text field in its window has the keyboard: the text chords are the field's. */
  typing?: true;
}

/** Titles the bar gives these menus when the app leaves the title out. */
export const STANDARD_TITLES: Readonly<Record<string, string>> = { file: "File", edit: "Edit", view: "View" };
/** Menus that stay the shell's. */
export const RESERVED_MENUS: ReadonlySet<string> = new Set(["dashi", "window", "help"]);

/** One line from the shell (the kit's side); null for anything else. */
export function parseShellMessage(line: string): ShellMessage | null {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return null;
  }
  if (!isRecord(value)) return null;
  const fields = value;
  if (fields.type === "select" && typeof fields.id === "string") return { type: "select", id: fields.id };
  if (fields.type === "quit") return { type: "quit" };
  if (fields.type === "stay") return { type: "stay" };
  if (fields.type === "error" && typeof fields.message === "string") return { type: "error", message: fields.message };
  if (fields.type === "open" && isOpenArgs(fields.args)) return { type: "open", args: [...fields.args] };
  if (fields.type === "keys" && typeof fields.shown === "boolean") return { type: "keys", shown: fields.shown };
  return null;
}

/** The item `id` of these menus, if it is there and can be chosen: a submenu's row never is, a row in a disabled one isn't. */
export function enabledItem(menus: readonly AppMenu[], itemId: string): AppMenuItem | null {
  const find = (rows: readonly AppMenuRow[], usable: boolean): AppMenuItem | null | undefined => {
    for (const row of rows) {
      if (row.kind !== "item") continue;
      if (row.id === itemId) return usable && row.enabled && row.items === undefined ? row : null;
      const inside = row.items === undefined ? undefined : find(row.items, usable && row.enabled);
      if (inside !== undefined) return inside;
    }
    return undefined;
  };
  for (const menu of menus) {
    const found = find(menu.items, true);
    if (found !== undefined) return found;
  }
  return null;
}
