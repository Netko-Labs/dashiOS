/**
 * One launcher row as data, and the rows made from what the ranking found:
 * an app (with its windows), a Settings pane, a setting with its control, a
 * window, one of Dashi's commands, an app's menu item, a file. Each says on
 * one line what it is (VS-2): the title, a few muted words, and at the right
 * its kind, or the key that does it, or its control.
 */

import type { ActionDef, ActionState, Args } from "../actions/index.ts";
import type { Entry } from "../shared/app-entries/index.ts";
import type { FileHit } from "../shared/files/index.ts";
import { PANES } from "../shared/settings/index.ts";
import type { AgentAct } from "./lib/agents/acts.ts";
import { commandGlyph } from "./lib/command-glyphs.ts";
import { outsideIcon } from "./lib/extension-rows.ts";
import { isPane, type LauncherItem, type LauncherWindow } from "./lib/items.ts";
import { prepare } from "./ranking/fold.ts";

/** A file row: its hit and the icon resolved for it. */
export interface FileRow extends FileHit {
  icon: string;
}

/** An image file, a one-color glyph drawn on a neutral tile (in a tone's ink: an extension's), an emoji, or none (a verb of the action list). */
export type RowIcon = { image: string } | { glyph: string; tone?: Tone } | { text: string } | { none: true };

/**
 * The ink an extension's tag or glyph is drawn in: the text at three strengths, the accent, and the error, warning
 * and success jobs (red, peach, green: CO-1), Dashi's tokens for the mode drawn. The wire's names are @dashi/applet's
 * (tree-rows.ts maps them).
 */
export type Tone = "primary" | "secondary" | "tertiary" | "accent" | "error" | "warning" | "success";

/** What Enter does on a row (verbs.ts adds what the action list and the other keys do). */
export type RowAction =
  | { kind: "open"; entry: Entry }
  /** Bring this window forward (an app with windows switches to its last one). */
  | { kind: "focus"; window: LauncherWindow }
  /** Run a registry action as the person. */
  | { kind: "run"; item: LauncherItem }
  /** Open System Settings at a setting's row. */
  | { kind: "reveal"; item: LauncherItem }
  | { kind: "open-file"; file: FileRow }
  | { kind: "copy"; text: string }
  /** Put these words in the field (the examples of the empty launcher). */
  | { kind: "type"; query: string }
  | { kind: "search-files"; query: string }
  | { kind: "find-software"; query: string }
  | { kind: "all-apps" }
  /** Agents' rows: Ask, Now, history (lib/agents/agent-rows.ts). */
  | { kind: "agent"; act: AgentAct }
  /** One of a launcher scope's verbs (scope.ts): the scope runs it. */
  | { kind: "scope"; verb: string }
  /** Run a registry action with these arguments (a fallback with the words typed; a link's, filled in). */
  | { kind: "run-args"; action: ActionDef; args: Args };

/** The section a row goes under once two kinds show. */
export type RowGroup = "answer" | "window" | "app" | "settings" | "command" | "menu" | "file" | "other";

/** A setting's state, drawn in the row: a switch Space flips, or the value it has. */
export type RowControl = { kind: "switch"; on: boolean } | { kind: "value"; text: string };

/**
 * What the preview column beside a list shows for the selected row (store-v2 frame L11): its words in a
 * block (a copy's text), a picture, or Markdown, and facts under them (From, Copied, Kind).
 */
export interface RowPreview {
  /** Words shown as they are, in a block (a copied line, a path). */
  text?: string;
  /** Markdown (an extension item's detail). */
  markdown?: string;
  /** A picture's path (a copied image). */
  image?: string;
  facts: readonly { title: string; text: string }[];
}

export interface Row {
  id: string;
  title: string;
  /** A few muted words after the title, on the same line. */
  detail?: string;
  /** What it is, right-aligned and muted ("App", "Settings"); empty for nothing. */
  kind: string;
  icon: RowIcon;
  action: RowAction;
  group?: RowGroup;
  /** What it was found as: the action list is the item's. */
  item?: LauncherItem;
  /** The key that does it, at the right in place of the kind ("⇧❖N"), so choosing it teaches the key. */
  shortcut?: string;
  control?: RowControl;
  /** Keys drawn as glyphs after the title (a shortcut being set): fonts may not have ❖. */
  chord?: string;
  /** The person's alias for it, a small badge after the title. */
  badge?: string;
  /** The title in SemiBold (the answer). */
  strong?: true;
  /** It closes or destroys something: the title is drawn in red's ink (CO-7), and as any row's once chosen. */
  danger?: true;
  /** A → at the right end: Enter goes somewhere in the launcher (All apps). */
  more?: true;
  /**
   * The agents' mauve, on an agents' row only (CO-3): "ask" draws the glyph
   * and the title in it, "dot" a dot on the icon. A selected row is still the
   * chosen row's (CO-9): selecting is the person's.
   */
  agent?: "ask" | "dot";
  /** A stop square at the right end (a running agent or task). */
  stop?: true;
  /** It waits on the person (an agent's question): its detail is attention's pink ink (CO-15). */
  attention?: true;
  /** Its name may be long (an extension's item): it gives way to the right end instead of running under it. */
  long?: true;
  /** A question asked in place (a verb's `confirm`): its words wrap, and the row grows to hold them (what it can reach is never cut). */
  question?: true;
  /** Shown in the preview column beside the list while it is selected (lib/preview-view.tsx). */
  preview?: RowPreview;
  /** An extension's tags at the right end ("Checks pass"), each in its tone's ink. */
  tags?: readonly { text: string; tone?: Tone }[];
}

const kindOf = (entry: Entry): string => (isPane(entry) ? "Settings" : "App");
export const iconOf = (entry: Entry): RowIcon => (entry.glyph ? { glyph: entry.glyph } : { image: entry.icon });

/** The name the person reads: their language's (Name[de]) when the entry has one. */
export const shownName = (entry: Entry): string => entry.localized?.name || entry.name;

/** "2 windows", "minimized". */
function windowCount(windows: readonly LauncherWindow[]): string {
  return windows.length === 1 ? "1 window" : `${windows.length} windows`;
}

/** An app or a pane; an app with windows open says how many, and Enter switches to its last one. */
export function entryRow(entry: Entry, prefix = "entry", windows: readonly LauncherWindow[] = []): Row {
  const [front] = windows;
  const detail = front ? windowCount(windows) : entry.detail;
  return {
    id: `${prefix}:${entry.id}`,
    title: shownName(entry),
    ...(detail ? { detail } : {}),
    kind: kindOf(entry),
    icon: iconOf(entry),
    action: front ? { kind: "focus", window: front } : { kind: "open", entry },
    group: isPane(entry) ? "settings" : "app",
  };
}

/**
 * Whether a file's name answers `query` as a name would: every word typed
 * starts a word of the name ("set" is not "sunset.png"; "tea no" is
 * "tea-notes.md"). LocalSearch matches inside words; the rows don't.
 */
export function fileNameMatches(name: string, query: string): boolean {
  const words = prepare(name).words;
  const typed = prepare(query).words;
  return typed.length > 0 && typed.every((word) => words.some((each) => each.startsWith(word)));
}

/** A folder as a row says it: its last part, with where it starts ("~/…/drafts"); a short one whole. */
export function shortFolder(folder: string): string {
  const parts = folder.split("/");
  if (parts.length <= 3) return folder;
  return `${parts[0] === "" ? "" : parts[0]}/…/${parts.at(-1)}`;
}

export function fileRow(file: FileRow): Row {
  const folder = file.mime === "inode/directory";
  return {
    id: `file:${file.url}`,
    title: file.name,
    detail: shortFolder(file.folder),
    kind: folder ? "Folder" : "File",
    icon: { image: file.icon },
    action: { kind: "open-file", file },
    group: "file",
  };
}

/** Where a window is, when that is worth a word: minimized, hidden, or on another Desktop. */
function whereIs(window: LauncherWindow): string | null {
  if (window.state === "minimized") return "minimized";
  if (window.state === "hidden") return "hidden";
  return window.desktop ?? null;
}

export function windowRow(window: LauncherWindow): Row {
  const where = whereIs(window);
  const title = window.title.trim() || window.appName;
  // The app's name, unless the title already is it ("Notes · Notes" says it twice).
  const app = title.toLocaleLowerCase() === window.appName.trim().toLocaleLowerCase() ? null : window.appName;
  const detail = [app, where].filter((part): part is string => part !== null).join(" · ");
  return {
    id: `window:${window.id}`,
    title,
    ...(detail ? { detail } : {}),
    kind: "Window",
    icon: { image: window.icon },
    action: { kind: "focus", window },
    group: "window",
  };
}

/**
 * A window as the empty launcher's "Open now" lists it (D1133): its app's name, then its title and where it is
 * ("~ · Desktop 2", "minimized"), the title left out when it only says the app again. ↩ brings it forward.
 */
export function openRow(window: LauncherWindow): Row {
  const title = window.title.trim();
  const said = title !== "" && title.toLocaleLowerCase() !== window.appName.trim().toLocaleLowerCase() ? title : null;
  const detail = [said, whereIs(window)].filter((part): part is string => part !== null).join(" · ");
  return {
    id: `open:${window.id}`,
    title: window.appName,
    ...(detail ? { detail } : {}),
    kind: "Window",
    icon: { image: window.icon },
    action: { kind: "focus", window },
    group: "window",
  };
}

/** A toggle's or a pick's state as the row draws it; null when it has none here (no Dock, no Wi-Fi). */
export function controlFor(state: ActionState | undefined): RowControl | null {
  if (typeof state === "boolean") return { kind: "switch", on: state };
  if (typeof state === "string" && state !== "") return { kind: "value", text: state };
  if (typeof state === "number") return { kind: "value", text: `${Math.round(state * 100) / 100}×` };
  return null;
}

const PANE_TITLES = new Map(PANES.map((pane) => [pane.id as string, pane]));

/** A registry action's row: a setting (with its control), a command, a menu item. */
export function actionRow(item: LauncherItem, icons: { app(id: string): string | undefined; dashi: string }): Row {
  const action = item.action;
  if (!action) throw new Error(`${item.id} is not an action`);
  const base = { id: `action:${action.address}`, title: action.title, item, ...(action.shortcut ? { shortcut: action.shortcut } : {}) };
  if (item.kind === "setting") {
    const pane = action.place ? PANE_TITLES.get(action.place.pane) : undefined;
    const control = controlFor(action.state?.());
    const detail = action.description || pane?.title;
    return {
      ...base,
      ...(detail ? { detail } : {}),
      kind: "Settings",
      icon: pane ? { glyph: pane.glyph } : { image: icons.dashi },
      // Enter goes to the place, at the row; Space flips the switch (launcher.tsx).
      action: { kind: "reveal", item },
      group: "settings",
      ...(control ? { control } : {}),
    };
  }
  // From outside Dashi (an applet, a script): its row says whose it is, in its own picture or the puzzle piece.
  if (action.from !== undefined) {
    return { ...base, kind: action.from, icon: outsideIcon(action.icon, action.source), action: { kind: "run", item }, group: "command" };
  }
  const appId = /^dashi:\/\/app\/([^/]+)\//.exec(action.address)?.[1];
  const icon = action.icon?.startsWith("/") ? action.icon : ((appId && icons.app(appId)) ?? icons.dashi);
  // Dashi's own commands draw their own glyph (Sleep a moon, Restart a circle back, Snippets its brackets), not one shared mark.
  const glyph = commandGlyph(action);
  return {
    ...base,
    // An agent tool's description is written for a model, not a person: no detail.
    ...(action.description && item.kind !== "menu" && action.source !== "tools" ? { detail: action.description } : {}),
    kind: item.kind === "menu" ? "Menu" : "Command",
    icon: glyph ? { glyph } : { image: icon },
    action: { kind: "run", item },
    group: item.kind === "menu" ? "menu" : "command",
  };
}
