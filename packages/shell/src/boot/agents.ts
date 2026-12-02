/**
 * Agents (main.tsx): who is connected, passwords and the vault, the agents'
 * own sheets, the launcher's agent runs (handoff), the agents' MCP server,
 * and Ask in the launcher.
 */

import type { startActions } from "../actions/index.ts";
import type { ActionState } from "../actions/types.ts";
import { createAgentUi, type QuestionVoice } from "../agent-sheets/index.ts";
import type { Ask } from "../agents/ask/types.ts";
import {
  AgentStore,
  type Agents,
  AloneRecords,
  aloneNotice,
  modelKeys,
  type Passwords,
  personAnswered,
  personPressedWindow,
  SHOW_RECORD,
  type SpokenLines,
  serveTokens,
  startAgents,
  startAsk,
  startPasswords,
  Teller,
  TOOLS,
  TurnWatch,
  tokensSocketPath,
  vaultTokenSource,
  WorkAlone,
  watchApprovals,
} from "../agents/index.ts";
import { createApprovalUi } from "../approval-sheet.tsx";
import { SETTINGS_APP_ID } from "../apps.ts";
import { runningCapsule } from "../capsule/index.ts";
import type { Compositor } from "../compositor/index.ts";
import { openFile } from "../file-manager.ts";
import { ContextSource, type HandoffShell, PANEL_LAYER, startHandoffShell } from "../handoff-shell.tsx";
import { LAUNCHER_MOTION } from "../launcher/resident.tsx";
import { SHELL_SENDER } from "../notifications/index.ts";
import type { Notifications } from "../notifications/service.ts";
import { regionDesktop } from "../region/index.ts";
import type { SettingsStore } from "../settings-app/index.ts";
import { machineDesktop } from "../settings-app/machine-desktop.ts";
import { agentRow, type RegistryStores, valueOf } from "../settings-app/registry/index.ts";
import { taskHooks } from "./assistant.ts";
import type { Arranging, Desktops } from "./desktop.ts";
import { panelTurns, trackTurns } from "./lib/agent-turns.ts";
import type { Switches } from "./notices.ts";
import type { Screenshots } from "./overlays.tsx";
import type { LateParts } from "./parts.ts";
import { openTerminal, runAddressAsPerson } from "./person-actions.ts";
import type { Late, Services } from "./services.ts";
import type { Stores } from "./session.ts";
import type { SettingsApps } from "./settings.ts";
import type { Guards, SystemStores } from "./system.ts";

type Actions = ReturnType<typeof startActions>;

export interface AgentBasics {
  agentStore: AgentStore;
  passwords: Passwords;
  agentUi: ReturnType<typeof createAgentUi>;
  turnWatch: TurnWatch;
  /** Work alone (agents/alone/): Settings › Agents turns it on, the menu bar shows it, the agents' server asks it. */
  alone: WorkAlone;
  /** tell_person's lines, said in Dashi's voice (agents/desktop/tell.ts). */
  teller: Teller;
}

/** Who is connected, passwords and the vault, the token proxy, and the sheets agents ask through. */
export function startAgentBasics(compositor: Compositor | null, services: Services, voice: QuestionVoice & SpokenLines): AgentBasics {
  // Agents (MCP) run here too; they start below, once what they reach exists.
  const agentStore = new AgentStore();
  // Passwords: Dashi's vault and the sources agents sign in from (agents/secrets/).
  const passwords = startPasswords();
  // Agents' API tokens stay home: dashi-agent asks here for its sandbox's token proxy (agents/tokens/).
  services.add("token proxy", serveTokens({ path: tokensSocketPath(), tokens: passwords.vault.tokens }));
  // The vault's questions to the person (a passkey, a payment): fingerprint or password.
  const approvalUi = createApprovalUi();
  watchApprovals(approvalUi);
  // A sheet's yes counts only if the person pressed it (agents/person.ts); an agent's question is said aloud, or typed.
  const agentUi = createAgentUi({
    inputOrigin: (params) => (compositor ? compositor.inputOrigin(params) : Promise.reject(new Error("no compositor"))),
    // The window an agent hands the person wears attention's pink until Done (agent-sheets/lib/turns.ts).
    windowRings: (params) => compositor?.windowRings(params) ?? Promise.resolve(),
    voice: () => voice,
  });
  services.add("agent sheets", () => agentUi.close());
  // A "Your turn" is in the menu bar's chip and the launcher's Now while it waits (agents/ask/now.ts).
  const turnWatch = new TurnWatch();
  trackTurns(agentUi, turnWatch, compositor);
  // Only the person turns Work alone on, with their own press in Settings; it ends with the shell (logout).
  const alone = new WorkAlone({
    // Its window, by its app id, asked of the compositor (`input-origin`): an agent's pointer or keys there, or no compositor, is a no.
    personPressed: () => (compositor ? personPressedWindow(compositor, SETTINGS_APP_ID) : Promise.resolve(false)),
    records: new AloneRecords(),
  });
  services.add("work alone", () => alone.close());
  return { agentStore, passwords, agentUi, turnWatch, alone, teller: new Teller(voice) };
}

/** A registry setting's value now, by the name agents know it by (settings-app/registry/). */
export function settingNow(name: string, stores: RegistryStores): ActionState {
  const row = agentRow(name);
  return row ? valueOf(row, stores) : null;
}

export interface Handoff {
  handoffShell: HandoffShell;
  /** The window, page and selection the next launcher opens with. */
  launcherContext: ContextSource;
  /** The run the next launcher opens talking to (a notification's Follow up). */
  talk: { run: string | null };
}

interface HandoffNeeds {
  compositor: Compositor | null;
  settingsStore: SettingsStore;
  basics: Pick<AgentBasics, "agentStore" | "turnWatch" | "agentUi">;
  notifications: Notifications;
  registryStores: RegistryStores;
  services: Services;
  late: Late<LateParts>;
}

/**
 * Agents from the launcher (agents/handoff/): tasks run in the background as user services, through
 * dashi-agent; one chip in the menu bar, its panel for their cards and questions, a notification when done.
 * What they reach (the registry, the menus, the launcher) is late-bound: they start once a person asks.
 */
export function startHandoff({ compositor, settingsStore, basics, notifications, registryStores, services, late }: HandoffNeeds): Handoff {
  const launcherContext = new ContextSource();
  const talk: { run: string | null } = { run: null };
  const handoffShell = startHandoffShell({
    settings: settingsStore,
    env: process.env,
    agents: basics.agentStore,
    // The agents' server starts below; the panel's Stop reaches it once it has.
    stopAgent: (id) => late.get("agents")?.stop(id),
    stopAgents: () => late.get("agents")?.stopAll(),
    showSpace: (space) => void compositor?.spaceSwitch({ space }).catch(() => {}),
    notifications: notifications.store,
    menus: () => late.get("menus").controller,
    personPressed: (layer) => (compositor ? personAnswered((params) => compositor.inputOrigin(params), layer) : Promise.resolve(false)),
    titleOf: (tool) => TOOLS.find((each) => each.name === tool)?.title,
    settingNow: (name) => settingNow(name, registryStores),
    setSettingAddress: () =>
      late
        .get("actions")
        .registry.list()
        .find((action) => action.tool === "set_setting")?.address ?? null,
    runAsPerson: (address, args) => runAddressAsPerson(late.get("actions"), address, args),
    openFile: (path) => openFile(`file://${path}`),
    openSettings: () => late.get("settingsApp").open("agents"),
    openTerminal: () => openTerminal(late.get("actions")),
    talkTo: (run) => {
      const overlays = late.get("overlays");
      if (overlays.has("launcher")) overlays.close("launcher");
      talk.run = run;
      late.get("launcher").open();
    },
    turns: panelTurns(basics.turnWatch, basics.agentUi, compositor, PANEL_LAYER),
  });
  services.add("handoff", () => handoffShell.close());
  return { handoffShell, launcherContext, talk };
}

/** When Work alone ends, a notification says why and what agents did; Show opens its record in Settings › Agents. */
function aloneNotices(alone: WorkAlone, notifications: Notifications, show: () => void): () => void {
  const posted = new Set<number>();
  const offEnd = alone.onEnd((record) => posted.add(notifications.store.notify(aloneNotice(record), 0, SHELL_SENDER)));
  const offActions = notifications.store.onEvent((event) => {
    if (event.type === "action" && posted.has(event.id) && (event.key === SHOW_RECORD || event.key === "default")) show();
  });
  return () => {
    offEnd();
    offActions();
  };
}

interface ServerNeeds {
  compositor: Compositor | null;
  basics: AgentBasics;
  handoff: Handoff;
  stores: Stores;
  desktops: Desktops;
  arranging: Arranging;
  system: SystemStores;
  guards: Guards;
  notifications: Notifications;
  switches: Switches;
  settings: Pick<SettingsApps, "forceQuit" | "paneServicesOf">;
  screenshots: Screenshots;
  services: Services;
  late: Late<LateParts>;
}

/** The agents' MCP server: they reach the same stores and controllers the menus use (agents/desktop/). */
export function startAgentServer(needs: ServerNeeds): Agents | null {
  const { compositor, basics, handoff, stores, desktops, arranging, system, guards, notifications, switches, settings, screenshots, late } = needs;
  const { settingsStore } = stores;
  const agents = compositor
    ? startAgents({
        compositor,
        // A launcher run's questions go to the agents' panel (and the sheets while it is closed).
        ui: handoff.handoffShell.ui(basics.agentUi),
        // A task's connection: Dashi's own assistant's conversation, else a run from the launcher.
        tasks: taskHooks(late, handoff.handoffShell.service),
        alone: basics.alone,
        sources: basics.passwords.sources,
        vault: basics.passwords.vault,
        store: basics.agentStore,
        tile: arranging.tile,
        arrangement: arranging.arrangement,
        desktop: {
          notifications: notifications.store,
          flags: switches.flags,
          dock: stores.dockPrefs,
          wifi: system.wifiStore,
          forceQuit: settings.forceQuit,
          tell: basics.teller,
          ...(desktops.displays ? { displays: desktops.displays } : {}),
          ...(desktops.spaces ? { spaces: desktops.spaces.controller } : {}),
          // The registry's rows agents may change go through settings.json, as the panes' do (settings-app/registry/).
          settings: settingsStore,
          lock: () => guards.lockScreen?.lock(),
          // Late-bound: Keep Awake starts after the agents (boot/keep-awake.ts); keep_awake reaches it once it has.
          keepAwake: {
            forAgent: (agent, minutes) => late.get("keepAwake").controller.forAgent(agent, minutes),
            agentOff: (agentId) => late.get("keepAwake").controller.agentOff(agentId),
            snapshot: () => late.get("keepAwake").controller.getSnapshot(),
          },
          region: regionDesktop(stores.region.store, settingsStore),
          machine: machineDesktop(settings.paneServicesOf, settingsStore),
          // Late-bound: the Setup Assistant is made after the agents, and an agent can only call it once connected.
          setup: { open: (page) => late.get("setupAssistant")?.open(page) },
          // Late-bound like the Setup Assistant: the menu bar's menus, apps' own included.
          menus: { of: (window) => late.get("menus").menusOf(window), run: (action, appName) => late.get("menus").run(action, appName) },
          // Late-bound too: ❖ chords an agent presses in Dashi's apps choose their menu items, as the person's do.
          appShortcut: (window, shortcut) => late.get("appShortcut")(window, shortcut),
          ...(screenshots.tools ? { recorder: screenshots.tools.recorder } : {}),
          clipboard: {
            recent: (limit) => late.peek("clipboard")?.recent(limit) ?? [], // late-bound: the history starts with the launcher
            put: async (text, from) => (await late.peek("clipboard")?.put(text, from)) ?? false,
          },
        },
      })
    : null;
  // An agent at work on another Desktop: its windows open there, before they are ever on screen (agents/desktop/elsewhere.ts).
  if (agents && arranging.arranger) arranging.arranger.elsewhere = (window) => agents.spaceFor(window);
  needs.services.add("agents", () => agents?.close());
  needs.services.add(
    "work alone notices",
    aloneNotices(basics.alone, notifications, () => late.get("settingsApp").open("agents", "work-alone")),
  );
  return agents;
}

interface AskNeeds {
  compositor: Compositor | null;
  settingsStore: SettingsStore;
  basics: AgentBasics;
  agents: Agents | null;
  actions: Actions;
  registryStores: RegistryStores;
  services: Services;
  late: Late<LateParts>;
}

/**
 * Agents in the launcher (agents/ask/): Ask, the plan run by the person's own Return, Now, and the history.
 * The answerer is Settings › Agents' choice; Claude's key is the vault's token item, else ANTHROPIC_API_KEY.
 */
export function startAskAgents({ compositor, settingsStore, basics, agents, actions, registryStores, services, late }: AskNeeds): Ask {
  const askAgents = startAsk({
    settings: settingsStore,
    agents: basics.agentStore,
    turns: basics.turnWatch,
    actions: () => actions.registry.list(),
    runApproved: (action, args, by) => actions.runApproved(action, args, by),
    runAsPerson: (address, args) => runAddressAsPerson(actions, address, args),
    // The launcher's Return, or a yes on the capsule's card (capsule/: a press there, or the Dashi key held and "yes" said).
    personPressed: async (task) =>
      (compositor ? await personAnswered((params) => compositor.inputOrigin(params), LAUNCHER_MOTION.namespace) : false) ||
      ((await runningCapsule.getSnapshot()?.personAnswered(task)) ?? false),
    settingNow: (name) => settingNow(name, registryStores),
    focus: async (window) => {
      await compositor?.focus({ window });
    },
    stopAgent: (id) => agents?.stop(id),
    openSettings: () => late.get("settingsApp").open("agents"),
    // A harness that isn't signed in signs in there (agents/ask/harness/).
    openTerminal: () => openTerminal(actions),
    keys: modelKeys(vaultTokenSource(basics.passwords.vault.tokens)),
  });
  services.add("ask", () => askAgents.close());
  return askAgents;
}
