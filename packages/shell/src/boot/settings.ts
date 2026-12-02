/**
 * The shell's own apps for settings (main.tsx): Force Quit, System Settings and
 * the stores its machine panes read, the Setup Assistant, and Dark Mode by the
 * time of day.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { windowPlaceOf } from "../accounts/index.ts";
import {
  type AgentStore,
  type Agents,
  type AloneRecord,
  Grants,
  type Passwords,
  personPressedWindow,
  recordText,
  stateDir,
  type WorkAlone,
} from "../agents/index.ts";
import { AutoAppearance, readPixels } from "../appearance/index.ts";
import { SETTINGS_APP_ID } from "../apps.ts";
import type { Compositor } from "../compositor/index.ts";
import { eyedropper } from "../eyedropper/index.ts";
import { openFile } from "../file-manager.ts";
import { type ForceQuit, startForceQuit } from "../force-quit/index.ts";
import { openOverlay } from "../overlay.tsx";
import { captureScreenNear } from "../screenshots/index.ts";
import { type PaneContext, type SettingsApp, startSettingsApp } from "../settings-app/index.ts";
import { registerPaneEntries } from "../settings-app/search.ts";
import { createPaneServices, type PaneServices } from "../settings-app/services.ts";
import { type SetupAssistant, startSetupAssistant } from "../setup/index.ts";
import { systemClipboard } from "../shared/clipboard/index.ts";
import type { VoiceParts } from "../voice/index.ts";
import type { Desktops } from "./desktop.ts";
import type { Switches } from "./notices.ts";
import type { LateParts } from "./parts.ts";
import type { Late, Services } from "./services.ts";
import type { Stores } from "./session.ts";
import type { Guards, SystemStores } from "./system.ts";

export interface SettingsApps {
  forceQuit: ForceQuit;
  /**
   * The machine panes' stores (Network, Bluetooth, Sound, Battery & Power, Users & Accounts), made when
   * Settings or an agent first needs them, from the stores the menus run (menus/start.tsx).
   */
  paneServicesOf: () => PaneServices;
}

/** Force Quit Applications, and the machine panes' stores, made on first use. */
export function startSettingsApps(compositor: Compositor | null, system: SystemStores, services: Services, late: Late<LateParts>): SettingsApps {
  // Force Quit Applications: from the Dashi menu and ⌥❖Esc (force-quit/).
  const forceQuit = startForceQuit(compositor);
  services.add("force quit", () => forceQuit.close());
  let paneServices: PaneServices | undefined;
  services.add("settings services", () => paneServices?.close());
  const paneServicesOf = (): PaneServices =>
    (paneServices ??= createPaneServices({
      shared: late.get("menus").shared,
      system: system.system.store,
      battery: late.get("batteryMonitor"),
      laptop: late.get("laptop"),
      refresh: late.get("autoRefresh"),
      keepAwake: late.peek("keepAwake")?.source ?? null,
      settingsPlace: windowPlaceOf(compositor, SETTINGS_APP_ID),
    }));
  return { forceQuit, paneServicesOf };
}

/** Dictation's history, words and profiles (Settings › Voice), once dictation runs. */
function dictationSource(late: Late<LateParts>): NonNullable<PaneContext["dictation"]> | null {
  const parts = late.peek("dictation");
  if (!parts?.history || !parts.lexicon) return null;
  const { history, lexicon } = parts;
  return { history, lexicon, copy: (text) => void systemClipboard().writeText(text), openFolder: () => openFile(`file://${lexicon.dir}`) };
}

/** Settings › Voice's sources: talking to Dashi, and what was dictated. */
const voiceSources = (talking: VoiceParts, late: Late<LateParts>) => ({ voice: talking, dictation: () => dictationSource(late) });

interface SettingsWindowNeeds {
  compositor: Compositor | null;
  stores: Stores;
  desktops: Desktops;
  system: SystemStores;
  guards: Guards;
  switches: Switches;
  passwords: Passwords;
  agentStore: AgentStore;
  /** Work alone (agents/alone/), for Settings › Agents. */
  alone: WorkAlone;
  agents: Agents | null;
  /** Talking to Dashi (voice/), for Settings › Voice. */
  talking: VoiceParts;
  settingsApps: SettingsApps;
  services: Services;
  late: Late<LateParts>;
}

/** One record of Work alone, whole, as a text file beside the agents' other files, opened in its app (Text Editor). */
function showAloneRecord(record: AloneRecord): void {
  const path = join(stateDir(), "work-alone-record.txt");
  try {
    mkdirSync(stateDir(), { recursive: true });
    writeFileSync(path, recordText(record), { mode: 0o600 });
    openFile(`file://${path}`);
  } catch (error) {
    console.error("dashi-shell: could not show the record of agents working alone:", error);
  }
}

/** Custom…'s eyedropper (eyedropper/): on the screen Settings is on, one pixel captured and read. */
function settingsEyedropper(compositor: Compositor): () => Promise<string | null> {
  return eyedropper({
    open: openOverlay,
    screen: async () => {
      const [outputs, windows] = await Promise.all([compositor.outputs(), compositor.windows().catch(() => [])]);
      return captureScreenNear(outputs, windows.find((each) => each.appId === SETTINGS_APP_ID)?.frame ?? null);
    },
    capture: (path, at) => compositor.capture({ path, rect: { x: at.x, y: at.y, width: 1, height: 1 } }),
    read: (path) => readPixels({ image: path }),
    dir: process.env.XDG_RUNTIME_DIR?.startsWith("/") ? process.env.XDG_RUNTIME_DIR : tmpdir(),
  });
}

export interface SettingsWindows {
  settingsApp: SettingsApp;
  setupAssistant: SetupAssistant;
}

/**
 * System Settings: from the Dashi menu, ❖, and the launcher (settings-app/). It registers itself as a
 * shell app, so it comes before the catalogs. Then the Setup Assistant, and Dark Mode by the time of day.
 */
export function startSettingsWindows(needs: SettingsWindowNeeds): SettingsWindows {
  const { compositor, stores, desktops, guards, switches, agents, services, late } = needs;
  const { settingsStore } = stores;
  // The trackpad key (system/keys.ts): off and on, kept in settings.json as Settings › Trackpad's switch is.
  const { hardware, pointers } = needs.system.system;
  hardware.setTrackpad({
    present: () => pointers.hasTrackpad,
    off: () => {
      settingsStore.reload();
      return settingsStore.getSnapshot().data.touchpad.off === true;
    },
    set: (off) => settingsStore.patch("touchpad", { off: off ? true : undefined }),
  });
  // Control Center's stores for Settings › Control Center, once the menus have made them.
  const settingsApp = startSettingsApp({
    controlCenter: () => late.peek("controlCenterEditor") ?? null,
    compositor,
    displays: desktops.displays,
    settings: settingsStore,
    pointers: needs.system.system.pointers,
    region: stores.region.store,
    passwords: needs.passwords,
    clipboard: () => late.peek("clipboard")?.history ?? null,
    // Read when the window opens, after the catalog is.
    installedApp: (id) => late.get("installedApp")(id),
    openSetup: () => late.get("setupAssistant")?.open(),
    flags: switches.flags,
    // The kept agent answers the sessions use; a fresh read of the file with no agents.
    grants: agents?.grants ?? new Grants(),
    // The person's own list of sites agents may use (Settings › Agents); without the agents' server, none to keep.
    ...(agents ? { sites: agents.sites } : {}),
    // Work alone needs the agents' server: without it nothing asks, and nothing is there to switch.
    ...(agents ? { alone: needs.alone, showAloneRecord } : {}),
    // Whose press it was in Settings' window (`input-origin`): an agent that may click changes nothing a wrong press pays for.
    ...(compositor ? { byPerson: () => personPressedWindow(compositor, SETTINGS_APP_ID), pickPixel: settingsEyedropper(compositor) } : {}),
    ...(guards.privacy ? { privacy: guards.privacy.store } : {}),
    answers: () => late.peek("askAgents")?.status ?? null,
    lock: () => guards.lockScreen?.lock(),
    services: needs.settingsApps.paneServicesOf,
    // Its Edit menu (Undo a setting) goes in the menu bar's store, made later.
    menus: () => late.get("appMenus").store,
    // Who is connected now, for Settings › Agents.
    agents: needs.agentStore,
    ...voiceSources(needs.talking, late),
    // Who Dashi is (Settings › Your Dashi); a file the person makes there opens in its app (Text Editor).
    persona: () => {
      const source = late.peek("persona");
      return source ? { source, openFile: (path: string) => openFile(`file://${path}`) } : null;
    },
  });
  late.set("settingsApp", settingsApp);
  services.add("settings app", () => settingsApp.close());

  // The Setup Assistant: at a person's first login, and from Settings > About and the launcher (setup/).
  // The launcher finds each Settings pane ("display" opens Displays).
  registerPaneEntries((pane) => settingsApp.open(pane));
  const setupAssistant = startSetupAssistant({
    compositor,
    settings: settingsStore,
    region: stores.region.store,
    flags: switches.flags,
    wifi: needs.system.wifiStore,
    system: needs.system.system.store,
    // Its last page teaches ❖ (setup/lib/pages/done.tsx): Try it opens the launcher.
    openLauncher: () => late.get("launcher").show(),
    // Its Agents page lists the harnesses installed (agents/ask/choices.ts).
    answers: () => late.peek("askAgents")?.status ?? null,
  });
  late.set("setupAssistant", setupAssistant);
  services.add("setup assistant", () => setupAssistant.close());
  // Auto appearance: Dark Mode by the time of day, when appearance.auto is on (appearance/auto.ts).
  const autoAppearance = new AutoAppearance({ flags: switches.flags, enabled: () => settingsStore.getSnapshot().data.appearance.auto === true });
  const stopAutoAppearance = autoAppearance.start();
  const stopFollowingAuto = settingsStore.subscribe(() => autoAppearance.tick());
  services.add("auto appearance", () => {
    stopFollowingAuto();
    stopAutoAppearance();
  });
  return { settingsApp, setupAssistant };
}
