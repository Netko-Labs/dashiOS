/**
 * What Dashi's agent may do on a TV without asking (Settings › Voice & Agent; docs/tv/design.md, "Settings";
 * decisions.md D1758): four kinds of step, each Yes (it just does it), Ask first (the band's card, answered with the
 * remote) or No (it is told it may not, and says so). Kept in settings.json under `agents.tvAllows`. The critical list
 * (consent.ts, D260) asks whatever this says: force quitting loses work.
 */

export type AllowChoice = "yes" | "ask" | "no";
export type AllowKind = "open" | "quit" | "settings" | "web";
export type TvAllows = Partial<Readonly<Record<AllowKind, AllowChoice>>>;

export const ALLOW_KINDS: readonly { kind: AllowKind; name: string; doing: string }[] = [
  { kind: "open", name: "Open apps and films", doing: "open something" },
  { kind: "quit", name: "Quit apps", doing: "close an app" },
  { kind: "settings", name: "Change settings", doing: "change a setting" },
  { kind: "web", name: "Use the web", doing: "use the web" },
];

export const ALLOW_DEFAULTS: Readonly<Record<AllowKind, AllowChoice>> = { open: "yes", quit: "ask", settings: "ask", web: "no" };
export const ALLOW_CHOICES: readonly AllowChoice[] = ["yes", "ask", "no"];
export const ALLOW_WORDS: Readonly<Record<AllowChoice, string>> = { yes: "Yes", ask: "Ask first", no: "No" };

const isChoice = (value: unknown): value is AllowChoice => value === "yes" || value === "ask" || value === "no";

export function isTvAllows(value: unknown): value is TvAllows {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const kinds = new Set<string>(ALLOW_KINDS.map((each) => each.kind));
  return Object.entries(value).every(([key, choice]) => kinds.has(key) && isChoice(choice));
}

export const allowOf = (allows: TvAllows | undefined, kind: AllowKind): AllowChoice => allows?.[kind] ?? ALLOW_DEFAULTS[kind];

const OPENS = new Set(["launch_app", "focus_window", "open_file", "open_in_preview"]);
const QUITS = new Set(["close_window", "force_quit_app", "close_tab"]);
/** Settings' tools that only read. */
const READS = /^(get|list)_/;

/** Which kind of step a tool is, by its name and its scope in the registry; null: none of the four (reading, seeing). */
export function allowKindOf(tool: string, scope: string | undefined): AllowKind | null {
  if (QUITS.has(tool)) return "quit";
  if (scope === "web") return "web";
  if (OPENS.has(tool)) return "open";
  if (scope === "settings" && !READS.test(tool)) return "settings";
  return null;
}
