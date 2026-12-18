/**
 * How a menu over a window takes the keyboard (PA-9, KB-1), on metal-ui's
 * behaviors. `useLayer`: Esc closes the topmost menu only, Tab stays inside
 * it, and the keyboard goes back to the control that opened it when it
 * closes. `useRoving`: its rows are one focus group, so the arrows, Home and
 * End move the keyboard between the rows that can be picked, the lit row
 * follows the keyboard, and typing a row's first letters lights it.
 *
 * What stays Dashi's, as the Mac's menus do it: the lit row is the one
 * place, so the keyboard is on it when there is one and with the window
 * when there is none. A menu opens with its ticked row lit (a pop-up
 * button's choice) and the keyboard on it, else with nothing lit; then ↓
 * lights the first row and ↑ the last (`litAfter`). The pointer lights the
 * row it is over and puts out the one it leaves, and Return picks the lit
 * row, whichever lit it.
 */

import type { WindowKeyInfo } from "@mirinjs/metal";
import { type FocusTarget, useLayer, useRoving } from "@mirinjs/metal-ui/behaviors";
import { useEffect, useRef, useState } from "react";
import { keyInputFor } from "./keys.ts";
import { litAfter } from "./menu-place.ts";

/** A row as the keys see it: what typing matches, and whether it can be picked. */
export interface MenuKeyRow {
  label: string;
  /** A separator, or a disabled row: drawn, never lit. */
  usable: boolean;
}

/** What a row's view takes (menu-row.tsx): whether Tab stops there, its handle, the pointer and the keyboard over it. */
export interface RowKeys {
  focusable: boolean;
  handle: (handle: unknown) => void;
  onHoverChange: (over: boolean) => void;
  onFocusChange: (event: { focused: boolean }) => void;
}

export interface MenuKeys {
  /** The lit row, by its place among the drawn rows. */
  lit: number | null;
  /** The lit row as the newest event left it (events reach Bun a round trip late). */
  current(): number | null;
  /** Light this row and put the keyboard on it (a submenu's row, as its child closes). */
  light(index: number): void;
  row(index: number): RowKeys;
  /** The rows' container: one focus group. */
  group: { focusGroup: true; selectsOnFocus?: true };
  /** The menu's own view: nothing under it takes a press, and Tab stays inside. */
  layer: { occlude: true; focusTrap?: true };
  /** The window's keys while the menu is open (its key view's `onWindowKeyDown`). */
  onWindowKey: (event: WindowKeyInfo) => void;
}

interface Handle extends FocusTarget {
  blur?: () => void;
}

/** What a view's ref hands over (a `ViewHandle`), as the keyboard's target: its `focus` and `blur`, when it has them. */
export function focusTargetOf(value: unknown): Handle | null {
  if (typeof value !== "object" || value === null) return null;
  const focus = "focus" in value && typeof value.focus === "function" ? value.focus : undefined;
  const blur = "blur" in value && typeof value.blur === "function" ? value.blur : undefined;
  return {
    ...(focus ? { focus: (options?: { visible?: boolean }): void => void focus.call(value, options) } : {}),
    ...(blur ? { blur: (): void => void blur.call(value) } : {}),
  };
}

export interface MenuKeysOptions {
  rows: readonly MenuKeyRow[];
  /** The row lit when it opens, the keyboard on it: a pop-up button's choice. */
  ticked: number | null;
  onClose: () => void;
  /** Return on the lit row. */
  onPick: (index: number) => void;
  /** Where the keyboard goes back when it closes: the control that opened it. */
  returnFocusTo?: { current: FocusTarget | null } | null;
}

export function useMenuKeys({ rows, ticked, onClose, onPick, returnFocusTo }: MenuKeysOptions): MenuKeys {
  const [lit, setLit] = useState<number | null>(ticked);
  // Events reach Bun a round trip late: each reads the newest lit row, not the one drawn.
  const latest = useRef(lit);
  latest.current = lit;
  const handles = useRef(new Map<number, Handle>());
  const items = rows.flatMap((row, index) => (row.usable ? [{ key: String(index), label: row.label }] : []));
  const roving = useRoving({
    items,
    highlighted: lit === null ? null : String(lit),
    onHighlightChange: (key) => {
      latest.current = key === null ? null : Number(key);
      setLit(latest.current);
    },
    typeahead: true,
  });
  const layer = useLayer({ open: true, modal: true, onDismiss: onClose, returnFocusTo: returnFocusTo ?? null });
  // The ticked row takes the keyboard as the menu opens; the lit row is the ring, so none is drawn.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as it opens
  useEffect(() => {
    if (ticked !== null) roving.highlight(String(ticked), { visible: false });
  }, []);
  const light = (index: number | null, visible: boolean): void => {
    if (index === null) return;
    roving.highlight(String(index), { visible });
  };
  return {
    lit,
    current: () => latest.current,
    light: (index) => light(index, true),
    row: (index) => {
      const own = roving.itemProps(String(index));
      return {
        focusable: rows[index]?.usable === true,
        handle: (handle) => {
          own.ref(handle);
          const target = focusTargetOf(handle);
          if (target) handles.current.set(index, target);
          else handles.current.delete(index);
        },
        // The pointer takes the light and the keyboard with it; leaving the lit row puts both back with the window.
        onHoverChange: (over) => {
          if (over) light(index, false);
          else if (latest.current === index) {
            roving.highlight(null, { focus: false });
            handles.current.get(index)?.blur?.();
          }
        },
        onFocusChange: own.onFocusChange,
      };
    },
    group: roving.groupProps,
    layer: { occlude: true, ...(layer.props.focusTrap ? { focusTrap: true as const } : {}) },
    onWindowKey: (event) => {
      if (roving.onKey(event)) return;
      const key = keyInputFor(event);
      if (key?.kind === "escape") layer.props.onWindowKeyDown(event);
      else if (key?.kind === "up" || key?.kind === "down") {
        const usable = rows.map((row) => row.usable);
        light(litAfter(usable, latest.current, key.kind === "up" ? -1 : 1), true);
      } else if (key?.kind === "enter" && latest.current !== null && rows[latest.current]?.usable) onPick(latest.current);
    },
  };
}
