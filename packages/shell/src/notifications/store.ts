/**
 * Every notification the desktop knows: which are live, which the banner stack shows, and the history the list
 * (the area) shows. Apps reach it through the D-Bus server (server.ts); the banners and the list through
 * `useNotifications`. A notification stays until it expires, the person dismisses it, or its app closes it; every
 * ending, action and reply is reported (`onEvent`). Critical ones never expire; at most `MAX_BANNERS` show, the rest
 * wait with their timers stopped.
 *
 * The person's choices (settings.ts, `setSettings`): an app not allowed is dropped, "Stays" never expires, "List
 * only" never shows a banner, and Focus hides banners and sounds but for urgent ones and the apps it lets through.
 * The history keeps closed ones until removed, a week old, or past `MAX_HISTORY`; the service keeps it across
 * restarts (lib/keep.ts, `restore`). While the list is open nothing shows as a banner, nor does later.
 */

import { useSyncExternalStore } from "react";
import { markClosed, recordInHistory } from "./lib/history.ts";
import { freeId, type Live } from "./lib/live.ts";
import { asChosen, dropped, heldByFocus, listOnly, playsSound, withSeen } from "./lib/policy.ts";
import { displayTime, HOVER_GRACE_MS, type Scheduler, timeoutScheduler } from "./lib/timing.ts";
import { hidesPreview, type NotificationSettings } from "./settings.ts";
import { CloseReason, type HistoryEntry, type Notification, type NotifyInput, type SeenApp, type StoreEvent, type StoreSnapshot } from "./types.ts";

export const MAX_BANNERS = 3;
/** The `sender` of a notification the shell posts itself (no app on the bus to ask): a click in the center always runs its action. */
export const SHELL_SENDER = "dashi:shell";
const MAX_LIVE = 64;

export interface StoreOptions {
  schedule?: Scheduler;
  now?: () => number;
}

/** Whether the app behind a notification (its bus name) is still connected. */
export type Presence = (sender: string) => Promise<boolean>;

export class NotificationStore {
  private readonly live = new Map<number, Live>();
  private history: HistoryEntry[] = [];
  private dnd = false;
  private centerOpen = false;
  private settings: NotificationSettings | undefined;
  private locked = false;
  private apps: readonly SeenApp[] = [];
  private presence: Presence = () => Promise.resolve(true);
  private nextId = 1;
  private snapshot: StoreSnapshot = { live: [], banners: [], history: [], doNotDisturb: false, hidePreviews: false, apps: [] };
  private readonly listeners = new Set<() => void>();
  private readonly eventListeners = new Set<(event: StoreEvent) => void>();
  private readonly schedule: Scheduler;
  private readonly now: () => number;

  constructor({ schedule = timeoutScheduler, now = Date.now }: StoreOptions = {}) {
    this.schedule = schedule;
    this.now = now;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): StoreSnapshot => this.snapshot;

  /** Hear notifications close and actions get invoked. */
  onEvent(listener: (event: StoreEvent) => void): () => void {
    this.eventListeners.add(listener);
    return () => this.eventListeners.delete(listener);
  }

  /** Show a notification, or replace the one `replacesId` names (same place and id); `sender` is the caller's bus name. Returns the id. */
  notify(input: NotifyInput, replacesId = 0, sender = ""): number {
    const existing = replacesId > 0 ? this.live.get(replacesId) : undefined;
    const id = replacesId > 0 ? replacesId : this.takeId();
    if (id >= this.nextId) this.nextId = id + 1;
    // An app the person turned off: an id, so the app is answered, and nothing else.
    if (dropped(input, this.settings)) {
      if (existing) this.close(id, CloseReason.dismissed);
      return id;
    }
    const notification: Notification = {
      ...asChosen(input, this.settings),
      id,
      sender,
      time: this.now(),
      revision: existing ? existing.notification.revision + 1 : 0,
    };
    existing?.cancel?.();
    this.live.set(id, { notification, cancel: null, held: new Set(), seen: this.centerOpen || listOnly(input, this.settings) });
    this.history = recordInHistory(this.history, notification);
    this.apps = withSeen(this.apps, notification, input.appIcon);
    this.trim();
    this.settle();
    if (playsSound(notification, this.settings, this.dnd)) this.emit({ type: "sound", notification });
    return id;
  }

  /** Close a live notification; false if there was none (nothing is reported then). */
  close(id: number, reason: CloseReason): boolean {
    if (!this.end(id, reason)) return false;
    this.settle();
    return true;
  }

  dismiss(id: number): boolean {
    return this.close(id, CloseReason.dismissed);
  }

  /** The person chose an action (a click is `default`): reported, then it closes unless resident. False if there is no such action. */
  invoke(id: number, key: string): boolean {
    const entry = this.live.get(id);
    if (!entry?.notification.actions.some((action) => action.key === key)) return false;
    this.emit({ type: "action", id, key });
    if (!entry.notification.resident) this.close(id, CloseReason.dismissed);
    return true;
  }

  /** The person answered in its reply field: reported, then it closes unless resident. False if it offers no reply. */
  reply(id: number, text: string): boolean {
    const entry = this.live.get(id);
    if (!entry?.notification.actions.some((action) => action.key === "inline-reply") || text.trim() === "") return false;
    this.emit({ type: "replied", id, text });
    if (!entry.notification.resident) this.close(id, CloseReason.dismissed);
    return true;
  }

  /** The pointer entered (`true`) or left a banner, or its More menu opened or closed (`by`): hold its countdown, or once nothing holds it give it a short one. */
  hold(id: number, held: boolean, by: "pointer" | "menu" = "pointer"): void {
    const entry = this.live.get(id);
    if (!entry) return;
    entry.held = held ? new Set([...entry.held, by]) : new Set([...entry.held].filter((one) => one !== by));
    entry.cancel?.();
    entry.cancel = null;
    if (entry.held.size === 0 && this.isCounting(entry, new Set(this.banners().map(({ id: shown }) => shown)))) {
      this.countdown(entry, HOVER_GRACE_MS);
    }
  }

  get doNotDisturb(): boolean {
    return this.dnd;
  }

  setDoNotDisturb(on: boolean): void {
    if (on === this.dnd) return;
    this.dnd = on;
    this.settle();
  }

  /** The person's choices (settings.json `notifications`): they shape what comes next and what shows now. */
  setSettings(settings: NotificationSettings | undefined): void {
    this.settings = settings;
    this.settle();
  }

  /** The screen locked or unlocked: "Unlocked" previews hide while it is locked. */
  setLocked(locked: boolean): void {
    if (locked === this.locked) return;
    this.locked = locked;
    this.settle();
  }

  /** Takes back the list kept from before a restart (lib/keep.ts): numbered afresh, before anything new. */
  restore(history: readonly HistoryEntry[], apps: readonly SeenApp[]): void {
    const back = history.map((entry) => ({ ...entry, id: this.takeId(), actions: [] }));
    for (const entry of back) this.nextId = entry.id + 1;
    this.history = [...back, ...this.history];
    this.apps = [...this.apps, ...apps.filter((app) => !this.apps.some((seen) => seen.key === app.key))];
    this.settle();
  }

  /** The center opened or closed: banners go away while it is open, and stay gone after. */
  setCenterOpen(open: boolean): void {
    if (open === this.centerOpen) return;
    this.centerOpen = open;
    if (open) {
      for (const entry of this.live.values()) {
        entry.seen = true;
        // Its banner is gone, so no pointer will ever leave it: let it count down.
        entry.held = new Set();
      }
    }
    this.settle();
  }

  /** How a click in the center finds out whether an app is still connected (the D-Bus server sets it). */
  setPresence(check: Presence | null): void {
    this.presence = check ?? (() => Promise.resolve(true));
  }

  /** Take notifications out of the list (the ids given, or all); a live one is dismissed first. Returns how many went. */
  remove(ids?: readonly number[]): number {
    const gone = new Set(ids ?? this.history.map((entry) => entry.id));
    const before = this.history.length;
    let ended = false;
    for (const id of gone) ended = this.end(id, CloseReason.dismissed) || ended;
    this.history = this.history.filter((entry) => !gone.has(entry.id));
    // A live one that ended changed the banners even if it was never in the history (a transient one).
    if (ended || this.history.length !== before) this.settle();
    return before - this.history.length;
  }

  /**
   * The person clicked a notification in the list: its app hears `default`, then it goes unless resident. False,
   * and nothing reported, if it has no `default` or its app has left the bus (the caller then just removes it).
   */
  async activate(id: number): Promise<boolean> {
    const found = this.history.find((entry) => entry.id === id);
    if (!found?.actions.some((action) => action.key === "default")) return false;
    const present = found.sender === SHELL_SENDER || (await this.presence(found.sender).catch(() => false));
    // It may have been removed, or replaced by a notification without the action, while we asked.
    const entry = this.history.find((candidate) => candidate.id === id);
    if (!present || !entry?.actions.some((action) => action.key === "default")) return false;
    this.emit({ type: "action", id, key: "default" });
    if (!entry.resident) this.remove([id]);
    return true;
  }

  // Internals.

  /** Close a live notification and report it, leaving the publishing to the caller. */
  private end(id: number, reason: CloseReason): boolean {
    const entry = this.live.get(id);
    if (!entry) return false;
    entry.cancel?.();
    this.live.delete(id);
    this.history = markClosed(this.history, id, { reason, time: this.now() });
    this.emit({ type: "closed", id, reason });
    return true;
  }

  private takeId(): number {
    this.nextId = freeId(this.nextId, this.live);
    return this.nextId;
  }

  /** Past the live cap the oldest non-critical ones close as `undefined`, then the oldest critical ones. */
  private trim(): void {
    if (this.live.size <= MAX_LIVE) return;
    const oldestFirst = [...this.live.values()].map(({ notification }) => notification);
    const order = [...oldestFirst.filter(({ urgency }) => urgency !== "critical"), ...oldestFirst.filter(({ urgency }) => urgency === "critical")];
    for (const notification of order) {
      if (this.live.size <= MAX_LIVE) return;
      this.close(notification.id, CloseReason.undefined);
    }
  }

  /** Whether a banner may show it: not once seen in the list, and not under Focus unless it lets it through. */
  private shown({ notification, seen }: Live): boolean {
    return !seen && (!this.dnd || !heldByFocus(notification, this.settings));
  }

  /** A banner that shows, or that DND hides: either way its time is running. */
  private isCounting(entry: Live, banners: ReadonlySet<number>): boolean {
    return entry.held.size === 0 && displayTime(entry.notification) !== null && (!this.shown(entry) || banners.has(entry.notification.id));
  }

  private banners(): Notification[] {
    return [...this.live.values()]
      .filter((entry) => this.shown(entry))
      .map((entry) => entry.notification)
      .slice(0, MAX_BANNERS);
  }

  private countdown(entry: Live, ms: number): void {
    const id = entry.notification.id;
    entry.cancel = this.schedule(() => {
      entry.cancel = null;
      this.close(id, CloseReason.expired);
    }, ms);
  }

  /** Start the countdown of whatever just became visible, then publish. */
  private settle(): void {
    const banners = this.banners();
    const showing = new Set(banners.map(({ id }) => id));
    for (const entry of this.live.values()) {
      const time = displayTime(entry.notification);
      if (time !== null && !entry.cancel && this.isCounting(entry, showing)) this.countdown(entry, time);
    }
    const live = [...this.live.values()].map((entry) => entry.notification);
    const hidePreviews = hidesPreview(this.settings, this.locked);
    this.snapshot = { live, banners, history: [...this.history], doNotDisturb: this.dnd, hidePreviews, apps: this.apps };
    for (const listener of [...this.listeners]) listener();
  }

  private emit(event: StoreEvent): void {
    for (const listener of [...this.eventListeners]) {
      try {
        listener(event);
      } catch (error) {
        console.error("dashi-shell: a notification listener threw:", error);
      }
    }
  }
}

export function useNotifications(store: NotificationStore): StoreSnapshot {
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}
