/**
 * What an app sends, parsed (protocol.ts): a "menus" message refused whole
 * at the first thing wrong, separators tidied, a submenu's rows one level deep.
 */

import { isRecord, isRefusal, type Refusal, refuse } from "@dashios/schema";
import { id as kitId, optionalBoolean, record, text } from "@dashios/schema/kit";
import { type AppMenu, type AppMenuRow, type ClientMessage, LIMITS, RESERVED_MENUS, STANDARD_TITLES } from "./protocol.ts";

const id = (value: unknown, what: string): string | Refusal => kitId(value, what, LIMITS.id);

export function parseRow(value: unknown, where: string, inSubmenu = false): AppMenuRow | Refusal {
  if (isRecord(value) && value.type === "separator") {
    const separator = record(value, where, ["type"]);
    return isRefusal(separator) ? separator : { kind: "separator" };
  }
  const fields = record(value, where, ["type", "id", "label", "shortcut", "enabled", "checked", "agents", "destructive", "items"]);
  if (isRefusal(fields)) return fields;
  if (fields.type !== undefined && fields.type !== "item") return refuse(`${where}: type must be "item" or "separator"`);
  const itemId = id(fields.id, `${where}: id`);
  if (isRefusal(itemId)) return itemId;
  const label = text(fields.label, `${where}: label`, LIMITS.label);
  if (isRefusal(label)) return label;
  const shortcut = fields.shortcut === undefined ? undefined : text(fields.shortcut, `${where}: shortcut`, LIMITS.shortcut);
  if (isRefusal(shortcut)) return shortcut;
  const enabled = optionalBoolean(fields.enabled, `${where}: enabled`);
  if (isRefusal(enabled)) return enabled;
  const checked = optionalBoolean(fields.checked, `${where}: checked`);
  if (isRefusal(checked)) return checked;
  const agents = optionalBoolean(fields.agents, `${where}: agents`);
  if (isRefusal(agents)) return agents;
  const destructive = optionalBoolean(fields.destructive, `${where}: destructive`);
  if (isRefusal(destructive)) return destructive;
  const items = fields.items === undefined ? undefined : childRows(fields.items, where, inSubmenu);
  if (isRefusal(items)) return items;
  return {
    kind: "item",
    id: itemId,
    label,
    ...(shortcut === undefined ? {} : { shortcut }),
    enabled: enabled ?? true,
    ...(checked === undefined ? {} : { checked }),
    ...(agents === false ? { agents: false as const } : {}),
    ...(destructive === true ? { destructive: true as const } : {}),
    ...(items === undefined ? {} : { items }),
  };
}

/** A submenu's rows: a list, one level deep, at most a menu's rows. */
function childRows(value: unknown, where: string, inSubmenu: boolean): AppMenuRow[] | Refusal {
  if (inSubmenu) return refuse(`${where}: a submenu's row has no submenu of its own`);
  if (!Array.isArray(value)) return refuse(`${where}: items must be a list`);
  if (value.length > LIMITS.rows) return refuse(`${where} has more than ${LIMITS.rows} rows`);
  const rows: AppMenuRow[] = [];
  for (const [at, item] of value.entries()) {
    const row = parseRow(item, `${where}, row ${at + 1}`, true);
    if (isRefusal(row)) return row;
    rows.push(row);
  }
  return tidy(rows);
}

/** A row and the rows of its submenu, as the limits and the ids count them. */
const withChildren = (rows: readonly AppMenuRow[]): AppMenuRow[] => rows.flatMap((row) => [row, ...(row.kind === "item" ? (row.items ?? []) : [])]);

/** Separators only between items: none first, last, or twice in a row. */
export function tidy(rows: readonly AppMenuRow[]): AppMenuRow[] {
  const out: AppMenuRow[] = [];
  for (const row of rows) {
    if (row.kind === "separator" && (out.length === 0 || out.at(-1)?.kind === "separator")) continue;
    out.push(row);
  }
  if (out.at(-1)?.kind === "separator") out.pop();
  return out;
}

function parseMenu(value: unknown, index: number): AppMenu | Refusal {
  const fields = record(value, `menu ${index + 1}`, ["id", "title", "items"]);
  if (isRefusal(fields)) return fields;
  const menuId = id(fields.id, `menu ${index + 1}: id`);
  if (isRefusal(menuId)) return menuId;
  const where = `menu “${menuId}”`;
  if (RESERVED_MENUS.has(menuId)) return refuse(`${where} is the shell's own`);
  const standard = STANDARD_TITLES[menuId];
  let title: string;
  if (menuId === "app") {
    if (fields.title !== undefined) return refuse(`${where} has no title: the bar shows the app's name`);
    title = "";
  } else if (fields.title === undefined && standard !== undefined) {
    title = standard;
  } else {
    const given = text(fields.title, `${where}: title`, LIMITS.title);
    if (isRefusal(given)) return given;
    title = given;
  }
  if (!Array.isArray(fields.items)) return refuse(`${where}: items must be a list`);
  if (fields.items.length > LIMITS.rows) return refuse(`${where} has more than ${LIMITS.rows} rows`);
  const rows: AppMenuRow[] = [];
  for (const [at, item] of fields.items.entries()) {
    const row = parseRow(item, `${where}, row ${at + 1}`);
    if (isRefusal(row)) return row;
    rows.push(row);
  }
  return { id: menuId, title, items: tidy(rows) };
}

/** The menus of a "menus" message (or what the kit is about to send). */
export function parseMenus(value: unknown): AppMenu[] | Refusal {
  if (!Array.isArray(value)) return refuse("menus must be a list");
  if (value.length > LIMITS.menus) return refuse(`more than ${LIMITS.menus} menus`);
  const menus: AppMenu[] = [];
  for (const [index, entry] of value.entries()) {
    const menu = parseMenu(entry, index);
    if (isRefusal(menu)) return menu;
    menus.push(menu);
  }
  const menuIds = new Set<string>();
  const itemIds = new Set<string>();
  let total = 0;
  for (const menu of menus) {
    if (menuIds.has(menu.id)) return refuse(`two menus are “${menu.id}”`);
    menuIds.add(menu.id);
    const rows = withChildren(menu.items);
    total += rows.length;
    for (const row of rows) {
      if (row.kind !== "item") continue;
      if (itemIds.has(row.id)) return refuse(`two items are “${row.id}”`);
      itemIds.add(row.id);
    }
  }
  if (total > LIMITS.total) return refuse(`more than ${LIMITS.total} rows in all`);
  return menus;
}

/** One line from an app. */
export function parseClientMessage(line: string): ClientMessage | Refusal {
  if (new TextEncoder().encode(line).byteLength > LIMITS.line) return refuse(`a line is longer than ${LIMITS.line} bytes`);
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return refuse("not JSON");
  }
  const fields = record(value, "the message", ["type", "menus", "typing"]);
  if (isRefusal(fields)) return fields;
  if (fields.type === "front" && fields.menus === undefined && fields.typing === undefined) return { type: "front" };
  if (fields.type !== "menus") return refuse('type must be "menus" or "front"');
  const typing = optionalBoolean(fields.typing, "typing");
  if (isRefusal(typing)) return typing;
  const menus = parseMenus(fields.menus);
  if (isRefusal(menus)) return menus;
  return typing ? { type: "menus", menus, typing } : { type: "menus", menus };
}
