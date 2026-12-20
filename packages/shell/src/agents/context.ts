/** What running a tool needs, and the shape of what it answers. */

import type { BrowserLink } from "../browser/bridge.ts";
import type { ToastiLink } from "../browser/toasti.ts";
import type { Compositor } from "../compositor/index.ts";
import type { Arrange, Tile } from "../layout.ts";
import type { AloneStatus } from "./alone/index.ts";
import type { Atspi, Placed, Rect } from "./atspi/index.ts";
import type { Question } from "./confirm.ts";
import type { Desktop, Elsewhere, Hands } from "./desktop/index.ts";
import type { AgentMask } from "./mask.ts";
import type { AgentUi, PersonAnswer } from "./presence.ts";
import type { Approval, LoginSource, SheetLogin, SignInAnswer, Vault } from "./secrets/index.ts";
import type { TreesRun } from "./window-tree/index.ts";

/** What the secrets tools need from the connection (desktop/secrets.ts). */
export interface SecretsRun {
  /** Whether the agent runs in Dashi's sandbox (or on another machine): sign-in is only for those. */
  confined: boolean;
  /** This connection's approvals of logins, by login key ("Allow for This Task", "Allow Once"). */
  approvals: Map<string, Approval>;
  /** The enabled login sources, in order. */
  sources(): readonly LoginSource[];
  /** The accessibility bus (null where there is none). */
  atspi(): Promise<(Pick<Atspi, "appFor" | "focusedIn"> & Partial<Pick<Atspi, "wake" | "watchChanges" | "changesOf">>) | null>;
  /** Ask the person which login, on the sheet. */
  ask(summary: string, logins: readonly SheetLogin[]): Promise<SignInAnswer>;
  /** A field Dashi typed a secret into (a code, a card): agents' pictures blank it for a while. */
  filled(window: number, rect: Rect | null, again?: Placed["again"]): void;
  /** Dashi's vault, for cards and payments. */
  vault: Pick<Vault, "cards" | "pay">;
  /** Run `work` with this agent's other calls held (Dashi checking a field and typing into it). */
  exclusive<T>(work: () => Promise<T>): Promise<T>;
  /** Give the window to the person until they press Done (true), pausing this agent. */
  handOver(window: number, reason: string): Promise<boolean>;
}

/** What the website tools need from the connection (desktop/browser.ts). */
export interface BrowserRun {
  /** Dashi's extension in the browser, when one is connected. */
  link(): BrowserLink | null;
  /** Until an extension connects (a browser just started), at most `ms`. */
  whenConnected(ms: number): Promise<BrowserLink | null>;
  /** Whether this agent may use `site`: allowed already, or the person says so now (sites.ts). */
  allowSite(site: string): Promise<boolean>;
  /** Whether it may, without asking. */
  mayUse(site: string): boolean;
  /** The tab this agent used last: the website tools' tab when none is named. */
  tab: number | null;
  /** The tabs this agent opened (open_url, a link that opened a tab): list_tabs marks them. Absent: none known. */
  opened?: Set<number>;
  /** On a TV: this agent's connection to Toasti, which the website tools use instead of an extension; `start` opens Toasti when it isn't (open_url). Else why not. */
  toasti?: (start: boolean) => Promise<ToastiLink | string>;
}

export interface ToolResult {
  content: Array<{ type: "text"; text: string } | { type: "image"; data: string; mimeType: string }>;
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

export const toolError = (text: string): ToolResult => ({ content: [{ type: "text", text }], isError: true });

export const text = (value: string, structured?: Record<string, unknown>): ToolResult => ({
  content: [{ type: "text", text: value }],
  ...(structured ? { structuredContent: structured } : {}),
});

/** A list or record as the agent reads it: JSON in the text, and again as structured content. */
export const json = (structured: Record<string, unknown>): ToolResult => text(JSON.stringify(structured), structured);

export interface RunContext {
  compositor: Compositor;
  ui: AgentUi;
  /** The desktop's own stores: notifications, switches, Wi-Fi, Force Quit, the lock screen. */
  desktop: Desktop;
  /** The agent seat: pointer and keyboard input in one window (desktop/hands.ts). */
  hands: Hands;
  /** The Space this agent works in when asked to work on another Desktop (desktop/elsewhere.ts). */
  elsewhere: Elsewhere;
  /** What its pictures blank (mask.ts): updated before every capture. */
  mask: AgentMask;
  /** Signing in and handing over (desktop/secrets.ts). */
  secrets: SecretsRun;
  /** Websites, through Dashi's browser extension (desktop/browser.ts). */
  browser: BrowserRun;
  /** Native windows as numbered elements (window-tree/); absent where there is no accessibility bus to read them. */
  trees?: TreesRun;
  /** What the agent's cursor is called on screen: its process name. */
  agent: string;
  /** Its connection's id (the agents' store's); absent for the person's own run. Keep Awake waits for it to end. */
  agentId?: number;
  /** What the menu bar says the agent is doing. Nothing the agent could not read itself goes in it. */
  status(text: string): void;
  /**
   * Resolves once this agent's sign on screen (its words, its row in the launcher's Open now, the menu bar's mark)
   * shows what it does now and the motion that started has ended; at once when it changed long enough ago. A
   * picture of the screen waits for it (lib/session/session-sign.ts, D1223). Absent for the person's own run.
   */
  signDrawn?(): Promise<void>;
  /** Tile, fill, center, or give a window its own frame back (arrange.ts). */
  tile(window: number, to: Arrange): Promise<void>;
  /** How the shell arranged a window (a tile, Fill), or null at its own frame (arrange.ts). */
  arrangement(window: number): Tile | null;
  /**
   * Whether this agent may read window titles and app ids, i.e. holds the
   * "see" scope. Only list_windows is allowed to say what a window is called
   * otherwise; every other result and status line names a window by its id,
   * or an agent with just "act" could read every title by trying ids.
   */
  mayName(): boolean;
  /**
   * Ask the person about this one action, on screen, and wait. True only if
   * they went ahead: a refusal, no answer, the agent leaving, or the screen
   * locking all come back false. The answer is never kept.
   */
  confirm(question: Question): Promise<boolean>;
  /**
   * Ask the person a question in words, said out loud and shown, and wait at
   * most `seconds` once it shows. Their own words, or that there are none:
   * never an answer made up.
   */
  question(question: string, seconds: number): Promise<PersonAnswer>;
  /** Whether agents work alone now, and for how long (alone/): what `get_work_alone` answers. */
  alone(): AloneStatus;
  /** Aborted when the agent gives up on this call, or leaves: sheets come down, nothing more is typed. */
  signal: AbortSignal;
}
