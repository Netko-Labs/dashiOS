import type { AgentStore, AloneRecord, AnswerStatus, Grants, Passwords, SiteGrants, WorkAlone } from "../agents/index.ts";
import type { ClipboardHistory } from "../clipboard/history.ts";
import type { DictationHistory, Lexicon } from "../dictation/index.ts";
import type { NotificationStore } from "../notifications/store.ts";
import type { PersonaSource } from "../persona/index.ts";
import type { PrivacyStore } from "../privacy/store.ts";
import type { RegionStore } from "../region/store.ts";
import type { FlagsStore } from "../shared/control-center/index.ts";
import type { AboutInfo } from "../shared/machine/index.ts";
import type { PaneId } from "../shared/settings/index.ts";
import type { PointerDevices } from "../system/index.ts";
import type { PhotoChooser } from "../wallpaper/chooser.ts";
import type { ControlCenterEditor } from "./control-center.tsx";
import type { XkbLayouts } from "./layouts.ts";
import type { ExtensionsPaneSource } from "./lib/panes/extensions.tsx";
import type { VoicePaneSource } from "./lib/panes/voice.tsx";
import type { ByPerson } from "./lib/person-only.ts";
import type { ScreensStore } from "./lib/screens.ts";
import type { PaneServices } from "./services.ts";
import type { SettingsStore } from "./store.ts";

/** What the panes read and change; the shell hands these in once (start.tsx). */
/** The person's list of sites agents may use, as Settings edits it. */
export type AheadSites = Pick<SiteGrants, "subscribe" | "ahead" | "allowAhead" | "forgetAhead" | "everyAgents">;

export interface PaneContext {
  /** settings.json. */
  settings: SettingsStore;
  /** Dark Mode and Do Not Disturb (Control Center's switches). */
  flags: FlagsStore;
  screens: ScreensStore;
  /** The system time zone, clock sync, and language (timedated and localed). */
  region: RegionStore;
  /** The agents' kept answers; revoking one also cuts it off in a live session. */
  grants: Pick<Grants, "entries" | "remove" | "revoke" | "restore" | "onChange">;
  /** The sites agents may use without asking, the person's list (Settings › Agents). */
  sites?: AheadSites;
  /** Work alone (agents/alone/): Settings › Agents turns it on and stops it, and lists its records. */
  alone?: Pick<WorkAlone, "subscribe" | "getSnapshot" | "start" | "stop" | "byPerson" | "records">;
  /**
   * Whether the person's own hands, not an agent's, just pressed in this window (the compositor's
   * `input-origin`): asked before a change only the person makes (lib/person-only.ts). Absent where
   * no compositor runs, and so no agent's pointer.
   */
  byPerson?: ByPerson;
  /** Opens one record of Work alone, whole, as text. */
  showAloneRecord?: (record: AloneRecord) => void;
  /** The apps' permissions the portal keeps (Privacy & Security); absent where the shell runs none. */
  privacy?: Pick<PrivacyStore, "subscribe" | "getSnapshot" | "revoke" | "refresh">;
  /** Dashi's vault and the login sources (Settings › Passwords). */
  passwords?: Passwords;
  /** The launcher's Ask: where Claude's key is, the local models, and the agents' history (Settings › Agents). */
  answers?: AnswerStatus;
  /** The clipboard history, for Settings › Keyboard's Clear History. */
  clipboard?: Pick<ClipboardHistory, "subscribe" | "getSnapshot" | "clear">;
  /** The notifications: the apps that have sent some (Settings › Notifications). */
  notifications?: Pick<NotificationStore, "subscribe" | "getSnapshot">;
  /** The installed app an app id or program stands for, as the Dock matches it: its name and icon. */
  installedApp?: (id: string) => { name: string; icon: string } | undefined;
  /** Talking to Dashi: its models and voices (Settings › Voice); absent where the shell runs no voice. */
  voice?: VoicePaneSource;
  /** Dictation (Settings › Voice): the history and copying a row, the words and profiles, and their folder; absent where dictation is not running. */
  dictation?: {
    history: Pick<DictationHistory, "subscribe" | "getSnapshot" | "remove" | "clear">;
    lexicon: Pick<Lexicon, "subscribe" | "getSnapshot" | "addWord" | "removeWord" | "addReplacement" | "removeReplacement">;
    copy(text: string): void;
    openFolder(): void;
  };
  /** Who Dashi is (Settings › Your Dashi): the choices as resolved, the person's character files, and opening one in its app. */
  persona?: { source: PersonaSource; openFile(path: string): void; dialogs?: { choose(): Promise<string | null>; save(name: string): Promise<string | null> } };
  /** The agents connected now (Settings › Agents: "Connected now"). */
  agents?: Pick<AgentStore, "subscribe" | "getSnapshot">;
  /** Which pointer devices are connected (Settings › Trackpad); absent where no compositor says. */
  pointers?: PointerDevices;
  /** The keyboard layouts xkb knows. */
  layouts: XkbLayouts;
  /** The desktop's file chooser for "Add a photo…" (Wallpaper). */
  chooser: PhotoChooser;
  /** Opens the folder a file is in, in Files (Wallpaper's Show in Files). */
  showInFiles(path: string): void;
  /** Control Center's stores and layout, for its editor (Settings › Control Center); null before the menus start. */
  controlCenter?: () => ControlCenterEditor | null;
  /** What was added to Dashi and the person's choices about each (Settings › Extensions); absent where applets don't run. */
  extensions?: ExtensionsPaneSource;
  /** Wi-Fi, Bluetooth, sound, power, and accounts: the machine panes (services.ts). */
  services: PaneServices;
  about(): AboutInfo;
  /** Locks the screen. */
  lock(): void;
  /** Opens the Setup Assistant again. */
  openSetup(): void;
  /** Go to another pane, scrolled to one of its rows (a row of the registry: `row` is its part after the pane). */
  show(pane: PaneId, row?: string): void;
  home: string;
}
