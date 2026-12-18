/**
 * The pieces start-up makes after something that calls them (main.tsx, boot/services.ts `Late`).
 * Each is reached through a callback that only runs once the shell is up: the power key asks
 * through the menus, which start after it; Settings lists the clipboard's history, which starts
 * with the launcher. Types only: nothing here loads at start.
 */

import type { Actions } from "../actions/index.ts";
import type { Ask } from "../agents/ask/types.ts";
import type { Agents, Assistant } from "../agents/index.ts";
import type { AppMenus } from "../app-menus/index.ts";
import type { BatteryMonitor } from "../battery/index.ts";
import type { Clipboard } from "../clipboard/index.ts";
import type { CompositorWindow, Frame } from "../compositor/index.ts";
import type { DictationParts } from "../dictation/index.ts";
import type { AutoRefresh } from "../display-config/index.ts";
import type { Extensions } from "../extensions/index.ts";
import type { FullscreenBars } from "../fullscreen.ts";
import type { KeepAwake, KeepAwakeSource } from "../keepawake/index.ts";
import type { Laptop } from "../laptop/index.ts";
import type { LauncherHost, LauncherScope, LauncherWorld } from "../launcher/index.ts";
import type { MenuBars } from "../menubar/index.ts";
import type { Menus } from "../menus/index.ts";
import type { OverlaySlots } from "../overlay-slots.ts";
import type { OverviewController } from "../overview/index.ts";
import type { PersonaSource } from "../persona/index.ts";
import type { ControlCenterEditor } from "../settings-app/control-center.tsx";
import type { SettingsApp } from "../settings-app/index.ts";
import type { SetupAssistant } from "../setup/index.ts";
import type { Entry } from "../shared/app-entries/index.ts";
import type { Clipboard as SystemClipboard } from "../shared/clipboard/index.ts";
import type { PillHub } from "../shared/pill/index.ts";
import type { UpdatesWaiting } from "../software/index.ts";
import type { AssistantHost } from "./assistant.ts";
import type { LauncherOpener } from "./launcher.tsx";
import type { OverlayKind } from "./overlays.tsx";

export interface LateParts {
  /** Where the capsule, the bar, dictation and Dashi's persona meet (docs/night-0.9-contract.md); set first, before any of them starts. */
  pill: PillHub;
  /** Who Dashi is, kept current from settings.json and the characters folder (boot/persona.ts); Settings › Your Dashi reads it. */
  persona: PersonaSource;
  /** Dictation (boot/dictation.ts): its history, for Settings › Voice. */
  dictation: DictationParts;
  overview: OverviewController | null;
  fullscreenBars: FullscreenBars | null;
  /** The Dock tile a new window of an app rises from (M2, dock/animation-targets.ts); null without one. */
  dockTileFor: (window: Pick<CompositorWindow, "id" | "appId">) => Frame | null;
  menuBars: MenuBars;
  menus: Menus;
  agents: Agents | null;
  /** Dashi's assistant, as it is talked to (boot/assistant.ts): made with the voice loop; the agents' server asks it for its connections' policy. */
  assistant: Assistant;
  /** The sheets, the keys and the settings' values the assistant uses, once they exist. */
  assistantHost: AssistantHost;
  actions: Actions;
  settingsApp: SettingsApp;
  setupAssistant: SetupAssistant;
  installedApp: (appId: string) => Entry | undefined;
  /** What the Dock calls a window's app, for Desktops named after their apps; set once the app catalog is read. */
  nameApp: (window: CompositorWindow) => string;
  /** The installed apps' names, as they are now: dictation's vocabulary starts with them (dictation/lexicon.ts). */
  appNames: () => string[];
  appMenus: AppMenus;
  /** Chooses the item of a window's app menus that shows a shortcut. */
  appShortcut: (window: number, shortcut: string) => Promise<boolean>;
  batteryMonitor: BatteryMonitor;
  laptop: Laptop;
  /** Keep Awake (boot/keep-awake.ts): what the surfaces read, and the controller the agents' tool asks. */
  keepAwake: { source: KeepAwakeSource; controller: KeepAwake };
  autoRefresh: AutoRefresh | null;
  controlCenterEditor: ControlCenterEditor;
  overlays: OverlaySlots<OverlayKind>;
  launcher: LauncherOpener;
  /** Copying an answer from the launcher (wl-copy). */
  launcherClipboard: SystemClipboard;
  /** Whether the Metal host publishes an accessibility tree (launcher/access.ts). */
  launcherAccess: { accessible: boolean };
  openWith: (appId: string, env: Record<string, string>) => boolean;
  openSheet: (pinned?: boolean, appName?: string) => void;
  clipboard: Clipboard;
  /** The launcher's Packages scope: Dashi's add-ons, got without leaving (applet-store/launcher-store.ts). */
  storeScope: LauncherScope;
  extensions: Extensions;
  launcherWorld: LauncherWorld;
  launcherHost: LauncherHost;
  askAgents: Ask;
  /** How many updates wait (software/waiting.ts): the daily look sets it, Packages' key in the Dock says it (DK-3). */
  updatesWaiting: UpdatesWaiting;
  /** Ends the shell: every service stopped, the last started first. */
  quit: () => void;
}
