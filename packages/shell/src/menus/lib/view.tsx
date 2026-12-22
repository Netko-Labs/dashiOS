/**
 * A dropdown, the way macOS draws one: a panel, rows with the label on the
 * left and the shortcut on the right, thin separators, disabled rows
 * greyed, a check in the gutter for the chosen one. Its rows and measures
 * are every menu's (@dashios/ui `MenuRow`, `MENU`), so the menu bar's, the
 * Dock's and a window's menus look alike. The pointer or the arrow keys
 * highlight a row; a click, Return or Space chooses it, and from the menu
 * bar ← → go to the next menu (bar-keys.ts). It stays on its screen
 * (place.ts). A submenu's row (▸) opens its child beside it, as a
 * window's menu does (@dashios/ui `useSubmenu`): on a rest, a click, → or
 * Return; ← or Esc closes it. It is regular glass, radius 10 (DE-4, RA-1; D782): the
 * compositor draws its rim and hairline, its rows the vibrant inks, the lit
 * one the solid accent under onAccent words; where glass is off, the solid
 * twin with the menu's edge.
 */

import { CLEAR, Frosted, menuHeight, type Size, useColors, useSubmenu, useTextSize } from "@dashios/ui";
import { useWindowGlass } from "@mirinjs/metal";
import { useState } from "react";
import { isEnabled, stepHighlight } from "../model.ts";
import type { MenuEntry } from "../types.ts";
import { dropdownRows, PanelRows, panelStyle, rowKinds } from "./dropdown-rows.tsx";
import { DROPDOWN, type DropdownAnchor, placeDropdown } from "./place.ts";
import { ChildDropdown, childKey } from "./sub-dropdown.tsx";

/**
 * A key in an open dropdown (GPUI's names): ↑ ↓ move the highlight, Return
 * or Space choose, ← → go to the bar's next menu (`side`), Esc closes.
 */
export function dropdownKey(
  key: string,
): { kind: "step"; direction: "up" | "down" } | { kind: "choose" } | { kind: "side"; toward: "left" | "right" } | { kind: "close" } | null {
  switch (key) {
    case "up":
    case "down":
      return { kind: "step", direction: key };
    case "enter":
    case "space":
      return { kind: "choose" };
    case "left":
    case "right":
      return { kind: "side", toward: key };
    case "escape":
      return { kind: "close" };
    default:
      return null;
  }
}

interface BarDropdownProps<A> {
  entries: readonly MenuEntry<A>[];
  /** The panel's left edge, in screen pixels (its center with `above`, its right edge with `alignRight`). */
  x: number;
  /** Ends at `x` instead of starting there: a status item's menu, which opens from the right of the bar. */
  alignRight?: boolean;
  /**
   * Opens upward instead of down from the menu bar, centered on `x`, with
   * its bottom edge this far above the screen's bottom edge (the Dock's menus).
   */
  above?: number;
  /** Opens at this point instead, its top-left there (top-right with `alignRight`), flipped where it would run off (the desktop's menu). */
  at?: { x: number; y: number };
  /** The popover surface's size (the screen under the bar), which the panel stays inside; 0 while not known. */
  room?: Size;
  /** Opened from the keyboard (the menu bar's ring): the first row it can choose is lit, as on a Mac. */
  fromKeys?: boolean;
  /** ← or →: the menu bar's next menu (menus/bar-keys.ts); a menu not from the bar has none. */
  onSide?: (toward: "left" | "right") => void;
  onChoose: (action: A) => void;
  onClose: () => void;
}

export function BarDropdown<A>({
  entries,
  x,
  above,
  at,
  alignRight = false,
  room = { width: 0, height: 0 },
  fromKeys = false,
  onSide,
  onChoose,
  onClose,
}: BarDropdownProps<A>) {
  const colors = useColors();
  const glass = useWindowGlass().available;
  const [highlight, setHighlight] = useState<number | null>(() => (fromKeys ? stepHighlight(entries, null, "down") : null));
  // Its width as last drawn (its least until then), to keep it inside the screen.
  const [width, setWidth] = useState<number>(DROPDOWN.minWidth);
  const submenu = useSubmenu();
  const anchor: DropdownAnchor =
    at !== undefined
      ? { kind: "point", ...at, ...(alignRight ? { end: true as const } : {}) }
      : above !== undefined
        ? { kind: "above", x, bottom: above }
        : alignRight
          ? { kind: "end", x }
          : { kind: "start", x };
  const size = useTextSize();
  const height = menuHeight(rowKinds(entries), size); // Rows grow with the text size.
  const place = placeDropdown(anchor, { width, height }, room);
  const choose = () => {
    const entry = highlight === null ? undefined : entries[highlight];
    if (entry?.kind !== "item" || !isEnabled(entry)) return;
    if (entry.items && highlight !== null) submenu.openNow(highlight, stepHighlight(entry.items, null, "down"));
    else if (entry.action) onChoose(entry.action);
  };
  const top = place.top ?? room.height - (place.bottom ?? 0) - (place.maxHeight ?? height);
  return (
    <>
      <Frosted
        level="regular"
        occlude
        testID="menu-panel"
        accessibilityRole="menu"
        onLayout={(bounds) => setWidth((now) => (Math.round(bounds.width) === now ? now : Math.round(bounds.width)))}
        onWindowKeyDown={(event) => {
          if (childKey(event.key, entries, submenu, onChoose)) return;
          const command = dropdownKey(event.key);
          const lit = highlight === null ? undefined : entries[highlight];
          if (command?.kind === "close") onClose();
          else if (command?.kind === "step") setHighlight((current) => stepHighlight(entries, current, command.direction));
          else if (command?.kind === "choose") choose();
          else if (command?.kind === "side" && command.toward === "right" && lit?.kind === "item" && lit.items && isEnabled(lit)) choose();
          else if (command?.kind === "side") onSide?.(command.toward);
        }}
        style={panelStyle(place, glass ? CLEAR : colors.menuEdge)}
      >
        <PanelRows rows={dropdownRows(entries, highlight, setHighlight, onChoose, submenu)} scrolls={place.maxHeight !== undefined} />
      </Frosted>
      <ChildDropdown entries={entries} parent={{ x: place.left, y: top, width }} room={room} submenu={submenu} onChoose={onChoose} />
    </>
  );
}
