/**
 * The menus under the status area's items: a menu bar extra's (a tray
 * icon's or an applet's, extras/). They open from the right of the bar,
 * below the item, and run through the one popover (controller.ts). The
 * battery's is a panel now (battery/lib/panel.tsx), and its rows' actions are
 * these. A tray app's or an applet's submenu opens beside its row (view.tsx).
 */

import type { ExtraMenuRow } from "../extras/index.ts";
import type { LaptopAction } from "../laptop/index.ts";
import type { MenuEntry } from "./types.ts";

/** A chosen row: an extra's (its source carries it out), or one of the battery panel's. */
export type StatusMenuAction =
  | { kind: "extra"; key: string; id: string }
  | { kind: "battery-settings" }
  /** "Using significant energy" or one of its apps was chosen: Activity Monitor's Energy tab, with that app selected. */
  | { kind: "activity-monitor"; app?: { key: string; name: string } }
  /** A laptop row: the power mode, the charge, the graphics card's holders (laptop/menu.ts). */
  | { kind: "laptop"; action: LaptopAction };

/** How deep a row sits (a separator: as deep as the row after it, so one between two of a submenu's rows is the submenu's). */
const depthAt = (rows: readonly ExtraMenuRow[], index: number): number => {
  for (let at = index; at < rows.length; at++) {
    const row = rows[at];
    if (row?.kind === "item") return row.depth ?? 0;
  }
  return 0;
};

/**
 * An extra's rows as menu entries. Its rows come flattened (extras/types.ts):
 * a submenu at the top becomes a row with ▸ and its child (Pause Syncing ▸,
 * the v10 menus' mockup 7); one deeper still is a heading shown, never
 * chosen, with its rows indented under it, inside that child.
 */
export function extraEntries(key: string, rows: readonly ExtraMenuRow[]): MenuEntry<StatusMenuAction>[] {
  const out: MenuEntry<StatusMenuAction>[] = [];
  for (let index = 0; index < rows.length; index++) {
    const row = rows[index] as ExtraMenuRow;
    if (row.kind === "separator" || !row.heading || (row.depth ?? 0) > 0) {
      out.push(entry(key, row, 0));
      continue;
    }
    const child: MenuEntry<StatusMenuAction>[] = [];
    while (index + 1 < rows.length && depthAt(rows, index + 1) > 0) child.push(entry(key, rows[++index] as ExtraMenuRow, 1));
    out.push({ kind: "item", label: row.label, action: null, items: child });
  }
  return out;
}

/** One row, `lift` levels nearer the top than it was flattened. */
function entry(key: string, row: ExtraMenuRow, lift: number): MenuEntry<StatusMenuAction> {
  if (row.kind === "separator") return { kind: "separator" };
  const indent = "    ".repeat(Math.max(0, (row.depth ?? 0) - lift));
  return {
    kind: "item",
    label: `${indent}${row.label}`,
    ...(row.checked === undefined ? {} : { checked: row.checked }),
    action: row.enabled && !row.heading ? { kind: "extra", key, id: row.id } : null,
  };
}
