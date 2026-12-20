/**
 * The daily look for updates, by the shell, so they are heard about when
 * Software is closed. Once a day (on a charger or with no battery, and
 * online) it asks flatpak and PackageKit what waits, without refreshing
 * PackageKit's lists (that can ask for a password) and without installing
 * anything, then posts one quiet notification for what it found: "3 app
 * updates and a system update are ready". The same set is told once, not
 * every day. A click, or its Show button, opens Packages on Updates. When it last looked, and
 * what it told, are kept in `software-check.json` in the state folder, so a
 * restarted shell doesn't look again before the day is up. How many wait is
 * Packages' count in the Dock (waiting.ts); when Packages' last window
 * closes it looks again and tells nothing (`recount`), so the count stays true.
 */

import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { int, list, maybe, nullable, num, obj, orElse, str } from "@dashi/shape";
import { type NotificationStore, type NotifyInput, SHELL_SENDER } from "../notifications/index.ts";
import { iconPath } from "../shared/apps/index.ts";
import type { FlatpakUpdate, Software } from "../shared/software/index.ts";
import { SOFTWARE_ID, type UpdatesWaiting } from "./waiting.ts";

export const DAY_MS = 24 * 3_600_000;
/** After the session starts: late enough not to slow it. */
export const FIRST_LOOK_MS = 3 * 60_000;
/** A look that couldn't run now (on battery, offline) is tried again after this. */
export const RETRY_MS = 3_600_000;

export interface CheckState {
  /** When it last looked (ms), or null. */
  checkedAt: number | null;
  /** The set it last told about, so the same updates aren't announced twice. */
  told: string | null;
}

export function checkPath(env: Readonly<Record<string, string | undefined>> = process.env, home: string = homedir()): string {
  return join(env.XDG_STATE_HOME || join(home, ".local", "state"), "dashi", "software-check.json");
}

const NO_STATE: CheckState = { checkedAt: null, told: null };
/** One field of the wrong shape is no state for that field; the other is kept. */
const CheckStateShape = obj({ checkedAt: orElse(nullable(num()), null), told: orElse(nullable(str({ max: 20_000 })), null) }, { strict: false });

/** The state file read; anything of the wrong shape is no state. */
export function parseCheckState(text: string): CheckState {
  try {
    return maybe(CheckStateShape, JSON.parse(text)) ?? NO_STATE;
  } catch {
    return NO_STATE;
  }
}

/** How long until the next look is due: 0 when it is due now. A clock set back counts as due. */
export function dueIn(checkedAt: number | null, now: number): number {
  if (checkedAt === null || checkedAt > now) return 0;
  return Math.max(0, checkedAt + DAY_MS - now);
}

/** What was found, as one string to compare with what was told. */
export function updatesKey(apps: readonly Pick<FlatpakUpdate, "id" | "version">[], system: number): string {
  return keyOf(apps.map(appKey), system);
}

const appKey = (app: Pick<FlatpakUpdate, "id" | "version">): string => `${app.id}@${app.version ?? ""}`;
const keyOf = (apps: readonly string[], system: number): string => JSON.stringify({ apps: [...apps].sort(), system });

const ToldShape = obj({ apps: list(str(), { max: 2000 }), system: int({ min: 0 }) });

/** What a told set held: its apps and how many system updates; nothing for none (or one that doesn't read). */
export function toldParts(told: string | null): { apps: string[]; system: number } {
  try {
    return (told === null ? null : maybe(ToldShape, JSON.parse(told))) ?? { apps: [], system: 0 };
  } catch {
    return { apps: [], system: 0 };
  }
}

/** "3 app updates and a system update"; null when there is nothing. */
export function updatesWords(apps: number, system: number): string | null {
  const appWords = apps === 0 ? null : apps === 1 ? "An app update" : `${apps} app updates`;
  if (system === 0) return appWords;
  return appWords ? `${appWords} and a system update` : "A system update";
}

/** A click on the notice. */
export const CLICK = "default";
/** Its Show button: a key of its own, since a banner draws no button for the click. */
export const SHOW = "show";

/**
 * The notice: a title short enough for a banner's one line ("Updates are
 * ready"), the counts in the body, and a Show button. Posted as the shell's
 * own, so a click in the notification center runs it too.
 */
export function updatesNotice(apps: number, system: number): NotifyInput | null {
  const words = updatesWords(apps, system);
  if (words === null) return null;
  const one = apps + (system > 0 ? 1 : 0) === 1;
  return {
    appName: "Packages",
    appIcon: iconPath("store"),
    summary: one ? "An update is ready" : "Updates are ready",
    body: `${words} ${one ? "waits" : "wait"} in Packages. Nothing installs on its own.`,
    actions: [
      { key: CLICK, label: "Show" },
      { key: SHOW, label: "Show" },
    ],
    urgency: "low",
    expireTimeout: -1,
    imagePath: "",
    desktopEntry: SOFTWARE_ID,
    category: "system",
    transient: false,
    resident: false,
  };
}

export interface SoftwareOpener {
  /** The windows on the desktop, by app id. */
  windows(): readonly { id: number; appId: string }[];
  /** Brings a window forward. */
  activate(id: number): void;
  /** Starts a first-party app with words for it (main.tsx `openWith`); false when it isn't there or didn't start. */
  openWith(appId: string, env: Record<string, string>): boolean;
  log?: (line: string) => void;
}

/** Show: Packages' window forward when it is open, else Packages started on Updates. What it did is logged. */
export function openSoftwareUpdates(opener: SoftwareOpener): void {
  const log = opener.log ?? ((line: string) => console.error(line));
  const window = opener.windows().find((each) => each.appId === SOFTWARE_ID);
  if (window) {
    log(`dashi-shell: the update notice brings Packages forward (window ${window.id})`);
    opener.activate(window.id);
    return;
  }
  const started = opener.openWith(SOFTWARE_ID, { DASHI_SOFTWARE_PAGE: "updates" });
  log(started ? "dashi-shell: the update notice opens Packages on Updates" : "dashi-shell: the update notice couldn't start Packages");
}

/** Packages on one of its sidebar's pages (its `DASHI_SOFTWARE_PAGE`), or brought forward as it is when it is open. */
export function openSoftwareOn(opener: SoftwareOpener, page: "updates" | "installed" | "applets" | "apps" | "extensions"): void {
  const log = opener.log ?? ((line: string) => console.error(line));
  const window = opener.windows().find((each) => each.appId === SOFTWARE_ID);
  if (window) {
    log(`dashi-shell: Packages comes forward (window ${window.id})`);
    opener.activate(window.id);
    return;
  }
  const started = opener.openWith(SOFTWARE_ID, { DASHI_SOFTWARE_PAGE: page });
  log(started ? `dashi-shell: Packages opens on ${page}` : "dashi-shell: Packages couldn't start");
}

export interface UpdateCheckOptions {
  software: Pick<Software, "hasFlatpak" | "hasPackageKit" | "flatpakUpdates" | "systemUpdates">;
  notifications: Pick<NotificationStore, "notify" | "onEvent">;
  /** Opens Software on its Updates page. */
  open(): void;
  /** Whether looking now is fine: on a charger (or no battery) and online. */
  canLook?: () => boolean;
  /** The state file; null keeps it in memory only. */
  statePath?: string | null;
  now?: () => number;
  setTimer?: (run: () => void, ms: number) => () => void;
  /** Told how many wait after every look, and at start what was last found: Packages' count in the Dock (waiting.ts). */
  waiting?: Pick<UpdatesWaiting, "set">;
}

const timeout = (run: () => void, ms: number): (() => void) => {
  const timer = setTimeout(run, ms);
  timer.unref?.();
  return () => clearTimeout(timer);
};

export class UpdateCheck {
  private state: CheckState;
  private cancel: () => void = () => {};
  private stopEvents: () => void = () => {};
  private noticeId = 0;
  private readonly now: () => number;
  private readonly setTimer: (run: () => void, ms: number) => () => void;

  constructor(private readonly options: UpdateCheckOptions) {
    this.now = options.now ?? Date.now;
    this.setTimer = options.setTimer ?? timeout;
    this.state = this.read();
  }

  start(): () => void {
    this.stopEvents = this.options.notifications.onEvent((event) => {
      if (event.type === "action" && event.id === this.noticeId && (event.key === CLICK || event.key === SHOW)) this.options.open();
    });
    // What was last found stands on Packages' key until the next look.
    const last = toldParts(this.state.told);
    this.options.waiting?.set(last.apps.length, last.system);
    this.schedule(Math.max(FIRST_LOOK_MS, dueIn(this.state.checkedAt, this.now())));
    return () => this.stop();
  }

  stop(): void {
    this.cancel();
    this.stopEvents();
  }

  /** When it last looked, and what waited then (a TV's Settings › Updates). */
  get last(): { checkedAt: number | null; apps: number; system: number } {
    const told = toldParts(this.state.told);
    return { checkedAt: this.state.checkedAt, apps: told.apps.length, system: told.system };
  }

  /** Looks now (when it may), tells what is new, and writes it down. */
  async look(): Promise<void> {
    if (this.options.canLook && !this.options.canLook()) return this.schedule(RETRY_MS);
    await this.lookAndKeep(true);
  }

  /**
   * Looks again now, telling nothing: Packages' last window closed, and what waits may have changed there. Whatever
   * it finds counts as told (the person just saw Packages), so the next daily look announces only what is new after.
   */
  async recount(): Promise<void> {
    await this.lookAndKeep(false);
  }

  /** Asks both sources, keeps what they say, says how many wait, and tells it when `tell` and it is new. */
  private async lookAndKeep(tell: boolean): Promise<void> {
    const { software } = this.options;
    const [apps, system] = await Promise.allSettled([
      software.hasFlatpak ? software.flatpakUpdates() : Promise.resolve([]),
      software.hasPackageKit ? software.systemUpdates(false) : Promise.resolve({ updates: [], restartCauses: [] }),
    ]);
    // Neither answered: try again in a while rather than wait a whole day.
    if (apps.status === "rejected" && system.status === "rejected") return this.schedule(RETRY_MS);
    // A source that failed is taken as it was last told: half an answer is never written down as "nothing waits"
    // there, which would tell the same updates again as new on the next look.
    const last = toldParts(this.state.told);
    const appKeys = apps.status === "fulfilled" ? apps.value.map(appKey) : last.apps;
    const systemCount = system.status === "fulfilled" ? system.value.updates.length : last.system;
    const key = keyOf(appKeys, systemCount);
    const notice = updatesNotice(appKeys.length, systemCount);
    if (tell && notice && key !== this.state.told) this.noticeId = this.options.notifications.notify(notice, 0, SHELL_SENDER);
    this.options.waiting?.set(appKeys.length, systemCount);
    this.state = { checkedAt: this.now(), told: notice ? key : null };
    this.write();
    // The half that failed is asked again in a while, not in a day.
    this.schedule(apps.status === "fulfilled" && system.status === "fulfilled" ? DAY_MS : RETRY_MS);
  }

  private schedule(ms: number): void {
    this.cancel();
    this.cancel = this.setTimer(() => void this.look(), ms);
  }

  private read(): CheckState {
    const path = this.options.statePath;
    if (!path) return NO_STATE;
    try {
      return parseCheckState(readFileSync(path, "utf8"));
    } catch {
      return NO_STATE;
    }
  }

  private write(): void {
    const path = this.options.statePath;
    if (!path) return;
    try {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(`${path}.new`, `${JSON.stringify(this.state)}\n`);
      renameSync(`${path}.new`, path);
    } catch (error) {
      console.error("dashi-shell: the update check's state wasn't saved:", error instanceof Error ? error.message : error);
    }
  }
}
