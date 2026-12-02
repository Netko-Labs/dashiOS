/**
 * Keep Awake's public types: what turning it on chooses, what it waits for,
 * who turned it on, the remembered settings (settings.json `keepAwake`), and
 * the snapshot every surface draws (the bar's item, its menu, Control
 * Center's tile and page, Settings).
 */

import type { LidSource } from "../display-config/index.ts";
import type { InhibitStore } from "../inhibit/index.ts";
import type { TakeLock } from "../shared/logind/index.ts";
import type { Heat } from "./lib/thermal.ts";

/** What turning it on chooses when nothing else is said (Settings › When you turn it on). */
export const KEEP_AWAKE_LENGTHS = ["hour", "two-hours", "until-off"] as const;
export type KeepAwakeLength = (typeof KEEP_AWAKE_LENGTHS)[number];

/** On battery with the lid shut and no monitor, it sleeps after this long (Settings: 1, 2, 4 hours or no limit). */
export const LID_LIMITS = ["1h", "2h", "4h", "none"] as const;
export type LidLimit = (typeof LID_LIMITS)[number];

/** Show in the menu bar: always (the quiet bean while off), or only while on. */
export const BAR_SHOWS = ["always", "while-on"] as const;
export type BarShow = (typeof BAR_SHOWS)[number];

/** settings.json `keepAwake`, as written: every key optional. */
export interface KeepAwakeSection {
  length?: KeepAwakeLength;
  /** "Keep working with the lid closed": off until turned on, then remembered. */
  lid?: boolean;
  limit?: LidLimit;
  bar?: BarShow;
}

/** The settings with their defaults filled in. */
export interface KeepAwakeSettings {
  length: KeepAwakeLength;
  lid: boolean;
  limit: LidLimit;
  bar: BarShow;
}

/**
 * An agent's run Keep Awake can wait for: an agent in sight in the agents' panel (`agent:<connection id>`, done
 * when it disconnects) or a run started from the launcher (`run:<id>`, done when it stops working).
 */
export interface RunRef {
  id: string;
  name: string;
  /** Where it runs (a folder's name), shown at the row's right. */
  where: string | null;
}

/** A download in Helium Keep Awake can wait for. */
export interface DownloadRef {
  id: string;
  /** Bytes still to come; null when the browser can't say. */
  left: number | null;
}

/** What ends it by itself. */
export type KeepAwakeUntil =
  /** Until the person (or the agent that turned it on) turns it off. */
  | { kind: "off" }
  /** Until a time, ms since the epoch: "For 1 hour", "For 2 hours", or an agent's minutes. */
  | { kind: "time"; at: number; length: "hour" | "two-hours" | "minutes" }
  /** Until these agents' runs have all finished. */
  | { kind: "runs"; runs: readonly RunRef[] }
  /** Until these downloads have all finished. */
  | { kind: "downloads"; ids: readonly string[] };

/** Who turned it on: the person, or an agent through Dashi's MCP server (its connection's id and name). */
export type KeepAwakeBy = { kind: "person" } | { kind: "agent"; id: number; name: string };

/** The guards that let it go by themselves: low battery, heat with the lid shut, the time limit shut on battery. */
export type GuardKind = "battery" | "heat" | "limit";

/** Why it went off: the person (or the agent that turned it on), a time or a run that ended, Allow Sleep, a guard. */
export type OffReason = "person" | "ended" | "allow-sleep" | GuardKind;

/** The lid paths' state (lid.ts): whether Dashi holds the lid now and whether it darkened the screens. */
export interface LidState {
  /** The machine has a lid switch (a laptop). */
  present: boolean;
  /** The lid is shut now. */
  closed: boolean;
  /** A screen other than the laptop's own is connected. */
  monitor: boolean;
  /** logind gave Dashi the lid (`handle-lid-switch`) while the option is on; false when the machine refused it. */
  held: boolean;
  /** The machine refused to give Dashi the lid: the row says so and stays off. */
  refused: boolean;
  /** Shut with no monitor while Dashi holds the lid: locked, every screen off, the session running. */
  dark: boolean;
}

export interface KeepAwakeSnapshot {
  on: boolean;
  /** What ends it by itself; null while off. */
  until: KeepAwakeUntil | null;
  by: KeepAwakeBy | null;
  settings: KeepAwakeSettings;
  lid: LidState;
  /** On battery now (the low battery guard and the lid line under the switch). */
  onBattery: boolean;
  /** The agents' runs one could wait for now ("Until Claude Code finishes"). */
  runs: readonly RunRef[];
  /** Helium's downloads in progress ("Until the download finishes"). */
  downloads: readonly DownloadRef[];
}

/** What the menu's, the page's and Settings' rows do (boot/keep-awake.ts carries them out). */
export interface KeepAwakeActions {
  /** On until `until`, or for the length Settings chose. */
  turnOn(until: KeepAwakeUntil | null): void;
  turnOff(): void;
  setLid(on: boolean): void;
  allowSleep(): void;
  /** Settings › Battery & power, at Keep Awake's group. */
  settings(): void;
}

/** An app holding the computer awake, as its row shows it. */
export interface HoldingApp {
  name: string;
  reason: string;
  /** Its icon's file; null: the generic one. */
  icon: string | null;
}

/** What the bar, the menu, Control Center and Settings read of Keep Awake, and what they do with it. */
export interface KeepAwakeSource {
  subscribe(listener: () => void): () => void;
  getSnapshot(): KeepAwakeSnapshot;
  /** The apps holding the computer awake now (Keep Awake's own hold is never one). */
  apps(): readonly HoldingApp[];
  actions: KeepAwakeActions;
  /** Ask Helium for its downloads again (the menu or the page opened). */
  refresh(): void;
}

/** What the controller reads and does (start.ts gives the real ones, a test fakes them). */
export interface KeepAwakeDeps {
  takeLock: TakeLock;
  /** The desktop's holds (inhibit/store.ts): idle neither blanks nor sleeps while Keep Awake's is there. */
  holds: InhibitStore;
  /** The lid; null on a machine without one (no lid switch). */
  lid: LidSource | null;
  /** A screen other than the laptop's own is connected. */
  monitor(): boolean;
  /** The battery's charge and whether it drains; null without a battery. */
  battery(): { percent: number; discharging: boolean } | null;
  /** The processor's heat now (lib/thermal.ts); null without sensors. */
  heat(): Heat | null;
  settings(): KeepAwakeSettings;
  /** Remember the lid option (settings.json). */
  saveLid(on: boolean): void;
  /** Lock the screen now. */
  lock(): void;
  /** Every screen off and kept so (true), or back on (false). */
  dark(dark: boolean): void;
  /** Put the computer to sleep, through logind (it locks first). */
  sleep(): void;
  /** One line, once: a notification. */
  say(line: string): void;
  /** The runs one could wait for now. */
  runs(): readonly RunRef[];
  /** Whether a run waited for is still going. */
  running(id: string): boolean;
  /** Helium's downloads in progress. */
  downloads(): readonly DownloadRef[];
}

/** What an agent's ask did (the MCP tool says it in words). */
export type AgentAnswer = "on" | "already-on" | "off" | "not-theirs" | "was-off";
