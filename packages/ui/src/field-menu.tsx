/**
 * A field's editing menu (D1702): a right click on a text field opens Cut,
 * Copy, Paste and Select All in Dashi's menu, and each does what its keys do
 * there (mirin's `TextInputHandle.edit`): the field gets the keyboard back
 * with what it held. Cut and Copy wait for a selection, and a secure field
 * never gives its words away.
 */

import { createPortal, type FieldEditCommand, type TextInputHandle, type TextSelection } from "@mirinjs/metal";
import { type ReactNode, type RefObject, useRef, useState } from "react";
import { OpenMenu } from "./open-menu.tsx";
import { MENU_SEPARATOR, type MenuEntry } from "./popup-menu.tsx";
import { useWindowLayer } from "./tooltip.tsx";

export interface FieldMenu {
  /** The field's handle: what the rows act on. */
  input: RefObject<TextInputHandle | null>;
  /** Give it the field's `onSelectionChange`: Cut and Copy wait for a selection. */
  onSelectionChange: (selection: TextSelection) => void;
  /** Give it the right click of the view around the field. */
  onContextMenu: (point: { x: number; y: number }) => void;
  /** The open menu, or nothing. */
  menu: ReactNode;
}

/** The rows: Cut and Copy only with words to give, Paste and Select All always. */
export function fieldMenuEntries(selected: boolean, secure: boolean, edit: (command: FieldEditCommand) => void): MenuEntry[] {
  const gives = selected && !secure;
  return [
    { label: "Cut", keys: "❖X", disabled: !gives, onPress: () => edit("cut") },
    { label: "Copy", keys: "❖C", disabled: !gives, onPress: () => edit("copy") },
    { label: "Paste", keys: "❖V", onPress: () => edit("paste") },
    MENU_SEPARATOR,
    { label: "Select All", keys: "❖A", onPress: () => edit("selectAll") },
  ];
}

export function useFieldMenu(testID: string, secure: boolean): FieldMenu {
  const input = useRef<TextInputHandle | null>(null);
  const selection = useRef<TextSelection>({ start: 0, end: 0 });
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const layer = useWindowLayer();
  const selected = selection.current.start !== selection.current.end;
  const open =
    at === null ? null : (
      <OpenMenu
        testID={`${testID}:edit-menu`}
        x={at.x}
        y={at.y}
        items={fieldMenuEntries(selected, secure, (command) => input.current?.edit(command))}
        onClose={() => setAt(null)}
        returnFocusTo={input}
      />
    );
  return {
    input,
    onSelectionChange: (next) => {
      selection.current = next;
    },
    onContextMenu: ({ x, y }) => setAt({ x, y }),
    menu: open === null || layer === null ? open : createPortal(open, layer),
  };
}
