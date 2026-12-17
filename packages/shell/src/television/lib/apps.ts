/** Which apps the TV's home lists, and in what order: the ones opened most first, then the rest by name. Pure. */

import { SCREENSHOT_APP_ID, SETTINGS_APP_ID, SETUP_APP_ID } from "../../apps.ts";
import type { Entry } from "../../shared/app-entries/index.ts";

/** The desktop's own: its settings are the home's here, and the rest is worked with a keyboard. */
const LEFT_OUT: ReadonlySet<string> = new Set([
  SETTINGS_APP_ID,
  SETUP_APP_ID,
  SCREENSHOT_APP_ID,
  "dev.dashi.activity-monitor",
  "dev.dashi.calculator",
  "dev.dashi.components",
  "dev.dashi.editor",
  "dev.dashi.notes",
  "dev.dashi.preview",
  "dev.dashi.terminal",
]);

/** A program in a terminal, a Settings pane (a glyph, no icon) and a hidden entry are no apps to open from a sofa. */
const isForTv = (entry: Entry): boolean => !LEFT_OUT.has(entry.id) && !entry.hidden && !entry.terminal && entry.glyph === undefined;

/** `often`: how much an app is opened, lately above all; 0 for never. */
export function appsForTv(entries: readonly Entry[], often: (id: string) => number): Entry[] {
  const listed = [...new Map(entries.filter(isForTv).map((entry) => [entry.id, entry])).values()];
  return listed.sort((a, b) => often(b.id) - often(a.id) || a.name.localeCompare(b.name));
}
