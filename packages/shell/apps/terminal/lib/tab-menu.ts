/**
 * A tab's right-click menu (the approved menus, 18 Dec): New Tab (as ❖T),
 * Duplicate Tab (a new shell in this tab's folder, beside it), Rename (in
 * place on the tab, no sheet), Move Tab to New Window, and the three Close
 * rows. Pure: the overlay draws it, the view does what each row says.
 */

import { MENU_SEPARATOR, type MenuEntry } from "@dashios/ui";
import { otherTabs, type Tabs, tabsRight } from "./tabs.ts";

export interface TabMenuActions {
  newTab(): void;
  duplicate(id: number): void;
  rename(id: number): void;
  moveToNewWindow(id: number): void;
  close(id: number): void;
  closeOthers(id: number): void;
  closeRight(id: number): void;
}

export function tabMenuItems(tabs: Tabs, id: number, actions: TabMenuActions): MenuEntry[] {
  return [
    { label: "New Tab", keys: "❖T", onPress: actions.newTab },
    { label: "Duplicate Tab", onPress: () => actions.duplicate(id) },
    { label: "Rename", onPress: () => actions.rename(id) },
    MENU_SEPARATOR,
    { label: "Move Tab to New Window", onPress: () => actions.moveToNewWindow(id) },
    MENU_SEPARATOR,
    { label: "Close Tab", keys: "❖W", onPress: () => actions.close(id) },
    { label: "Close Other Tabs", disabled: otherTabs(tabs, id).length === 0, onPress: () => actions.closeOthers(id) },
    { label: "Close Tabs to the Right", disabled: tabsRight(tabs, id).length === 0, onPress: () => actions.closeRight(id) },
  ];
}
