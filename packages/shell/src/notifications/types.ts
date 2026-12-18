/** The notification store's data: what an app sent, and what happened to it. */

export type Urgency = "low" | "normal" | "critical";

/** Why a notification went away: the numbers NotificationClosed carries. */
export const CloseReason = {
  expired: 1,
  dismissed: 2,
  closedByApp: 3,
  undefined: 4,
} as const;
export type CloseReason = (typeof CloseReason)[keyof typeof CloseReason];

export interface NotificationAction {
  key: string;
  label: string;
}

/** A row of a notification's More menu (more-actions.ts): an action, or null for a line. */
export type MoreRow = NotificationAction | null;

/** What `Notify` carries, cleaned (see parse.ts). */
export interface NotifyInput {
  appName: string;
  appIcon: string;
  summary: string;
  body: string;
  actions: NotificationAction[];
  urgency: Urgency;
  /** The `expire_timeout` in ms: -1 asks for the default, 0 for never. */
  expireTimeout: number;
  imagePath: string;
  desktopEntry: string;
  category: string;
  /** Not for the notification center's history. */
  transient: boolean;
  /** Stays after an action is invoked. */
  resident: boolean;
  /** The sound it asks for (`sound-file`, `sound-name`), or that it asks for none (`suppress-sound`). */
  sound?: { file?: string; name?: string; silent?: true };
  /** The reply field's placeholder (`x-kde-reply-placeholder-text`), when it offers `inline-reply`. */
  replyPlaceholder?: string;
  /**
   * The shell's own line about something that stopped, not an app's (Keep Awake's guards): its glyph is drawn quiet,
   * in the text on the quiet disc, as caffeine/guards.png draws it (D1006). Never from D-Bus.
   */
  quiet?: true;
}

export interface Notification extends NotifyInput {
  id: number;
  /** When this version arrived, ms since the epoch. */
  time: number;
  /** How many times an app has replaced it (0 for the first). */
  revision: number;
  /** The bus name the app called from (`:1.42`); empty when unknown. */
  sender: string;
}

/** A notification in the history, with how it ended once it has. */
export interface HistoryEntry extends Notification {
  closed?: { reason: CloseReason; time: number };
}

export type StoreEvent =
  | { type: "closed"; id: number; reason: CloseReason }
  | { type: "action"; id: number; key: string }
  /** The person answered in the reply field (`NotificationReplied`, the KDE extension). */
  | { type: "replied"; id: number; text: string }
  /** A notification arrived that the person's choices say to play a sound for. */
  | { type: "sound"; notification: Notification };

/** An app that has sent a notification, as Settings › Notifications lists it: keyed as its choices are (settings.ts `appKeyOf`). */
export interface SeenApp {
  key: string;
  name: string;
  icon: string;
  /** When it last sent one, ms since the epoch. */
  last: number;
}

export interface StoreSnapshot {
  /** Not yet closed, oldest first. */
  live: readonly Notification[];
  /** What the banner stack shows, oldest first. */
  banners: readonly Notification[];
  /** What the notification center lists: everything that wasn't transient and hasn't been removed, oldest first, closed or not. */
  history: readonly HistoryEntry[];
  /** Focus is on: banners and sounds are held back but for the apps let through and anything urgent. */
  doNotDisturb: boolean;
  /** What a notification says is hidden now (Settings' "Show what a notification says": Never, or Unlocked while locked). */
  hidePreviews: boolean;
  /** Every app that has sent a notification, newest first. */
  apps: readonly SeenApp[];
}
