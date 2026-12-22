/**
 * Text Editor's menus in the menu bar (the kit's `useAppMenus`): File (new
 * window, open, the kept drafts no window holds, close, save, earlier versions, deleting a draft), Edit (Undo
 * on the app's own history; Cut, Copy, Paste, and Select All typed into the
 * field with the keyboard, as its own keys would be; Find, Replace, Go to
 * Line), and View (line numbers, the font). The ❖ shortcuts are real: the
 * shell matches a pressed chord against the enabled rows
 * (app-menus/shortcut.ts), and a chord no enabled row shows reaches the
 * field as its Ctrl chord, so ❖C still copies in the Find field while the
 * text has nothing selected. Cut and Copy are enabled while text is
 * selected. The shell offers ❖W to the app's own row first, so ❖W is Close;
 * ❖Q stays the shell's. Neither asks: the document saves on its own.
 */

import { redoLabel, undoLabel } from "@dashios/ui";
import { enabledIds, type MenuSpec } from "../../kit/index.ts";
import { TAB_WIDTHS, type TabWidth } from "./prefs.ts";

export interface MenuContext {
  /** The document has a file (Untitled has none: it is a draft). */
  hasFile: boolean;
  /** An Untitled document nobody has typed in. */
  pristine: boolean;
  /** The file has earlier versions to go back to. */
  hasVersions: boolean;
  canUndo: boolean;
  canRedo: boolean;
  /** Text is selected in the document: Cut and Copy have something to take. */
  hasSelection: boolean;
  /** What Undo and Redo would take back ("Typing", "Replace All"): the rows say so, as every app's do. */
  undoName?: string | null;
  redoName?: string | null;
  hasMatches: boolean;
  monospace: boolean;
  lineNumbers: boolean;
  /** How far apart the tab stops are (prefs.ts `TAB_WIDTHS`). */
  tabWidth: TabWidth;
  caseSensitive: boolean;
  /** Kept drafts no window holds (drafts.ts): File › Open Drafts brings them back. */
  keptDrafts?: number;
  actions: {
    newWindow(): void;
    open(): void;
    openDrafts?(): void;
    close(): void;
    save(): void;
    saveAs(): void;
    revertTo(): void;
    deleteDraft(): void;
    undo(): void;
    redo(): void;
    cut(): void;
    copy(): void;
    paste(): void;
    selectAll(): void;
    find(): void;
    findNext(step: 1 | -1): void;
    replace(): void;
    goToLine(): void;
    toggleCase(): void;
    toggleLineNumbers(): void;
    toggleMonospace(): void;
    tabWidth(width: TabWidth): void;
    fontSize(step: 1 | -1 | 0): void;
  };
}

/** What each row does when chosen, by its id. */
function menuHandlers(actions: MenuContext["actions"]): Readonly<Record<string, () => void>> {
  return {
    new: actions.newWindow,
    open: actions.open,
    "open-drafts": () => actions.openDrafts?.(),
    close: actions.close,
    save: actions.save,
    "save-as": actions.saveAs,
    revert: actions.revertTo,
    "delete-draft": actions.deleteDraft,
    undo: actions.undo,
    redo: actions.redo,
    cut: actions.cut,
    copy: actions.copy,
    paste: actions.paste,
    "select-all": actions.selectAll,
    find: actions.find,
    "find-next": () => actions.findNext(1),
    "find-previous": () => actions.findNext(-1),
    replace: actions.replace,
    "go-to-line": actions.goToLine,
    "match-case": actions.toggleCase,
    "line-numbers": actions.toggleLineNumbers,
    monospace: actions.toggleMonospace,
    bigger: () => actions.fontSize(1),
    smaller: () => actions.fontSize(-1),
    "actual-size": () => actions.fontSize(0),
    ...Object.fromEntries(TAB_WIDTHS.map((width) => [`tab-width-${width}`, () => actions.tabWidth(width)])),
  };
}

export function editorMenus(context: MenuContext): { menus: MenuSpec[]; run: (id: string) => void } {
  const { actions } = context;
  const menus: MenuSpec[] = [
    {
      id: "file",
      items: [
        { id: "new", label: "New", shortcut: "❖N" },
        { id: "open", label: "Open…", shortcut: "❖O" },
        { id: "open-drafts", label: "Open Drafts", enabled: (context.keptDrafts ?? 0) > 0 },
        { type: "separator" },
        { id: "close", label: "Close", shortcut: "❖W" },
        { id: "save", label: context.hasFile ? "Save" : "Save…", shortcut: "❖S", enabled: context.hasFile || !context.pristine },
        { id: "save-as", label: "Save As…", shortcut: "⇧❖S" },
        { id: "revert", label: "Revert To…", enabled: context.hasFile && context.hasVersions },
        { id: "delete-draft", label: "Delete Draft…", enabled: !context.hasFile && !context.pristine },
      ],
    },
    {
      id: "edit",
      items: [
        { id: "undo", label: undoLabel(context.canUndo ? context.undoName : null), shortcut: "❖Z", enabled: context.canUndo },
        { id: "redo", label: redoLabel(context.canRedo ? context.redoName : null), shortcut: "⇧❖Z", enabled: context.canRedo },
        { type: "separator" },
        { id: "cut", label: "Cut", shortcut: "❖X", enabled: context.hasSelection },
        { id: "copy", label: "Copy", shortcut: "❖C", enabled: context.hasSelection },
        { id: "paste", label: "Paste", shortcut: "❖V" },
        { id: "select-all", label: "Select All", shortcut: "❖A" },
        { type: "separator" },
        { id: "find", label: "Find", shortcut: "❖F" },
        { id: "find-next", label: "Find Next", shortcut: "❖G", enabled: context.hasMatches },
        { id: "find-previous", label: "Find Previous", shortcut: "⇧❖G", enabled: context.hasMatches },
        { id: "replace", label: "Find and Replace…" },
        { id: "match-case", label: "Match Case", checked: context.caseSensitive },
        { type: "separator" },
        { id: "go-to-line", label: "Go to Line…", shortcut: "❖L" },
      ],
    },
    {
      id: "view",
      items: [
        { id: "line-numbers", label: "Line Numbers", checked: context.lineNumbers },
        { id: "monospace", label: "Monospaced Font", shortcut: "⇧❖T", checked: context.monospace },
        { type: "separator" },
        { id: "bigger", label: "Bigger", shortcut: "❖=" },
        { id: "smaller", label: "Smaller", shortcut: "❖-" },
        { id: "actual-size", label: "Actual Size", shortcut: "❖0" },
        { type: "separator" },
        // A set of choices: the one in use is ticked.
        ...TAB_WIDTHS.map((width) => ({ id: `tab-width-${width}`, label: `Tab Width: ${width}`, checked: context.tabWidth === width })),
      ],
    },
  ];

  const handlers = menuHandlers(actions);
  const run = (id: string): void => {
    if (enabledIds(menus).has(id)) handlers[id]?.();
  };
  return { menus, run };
}
