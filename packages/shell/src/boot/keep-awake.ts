/**
 * Keep Awake (main.tsx; keepawake/): started with what it reads and does.
 * logind's locks only where power is on (a real Dashi session: a shell in a
 * development window holds nothing on the developer's machine); the lid
 * where the kernel has a lid switch (or `DASHI_LID` stands for one); the
 * screens, the battery, settings.json, the agents' runs and the launcher's,
 * Helium's downloads through Dashi's extension; the lock screen, the idle
 * policy's dark hold, sleep through power/ (which locks first), and a
 * notification for each guard. The bar, its menu, Control Center and
 * Settings all read the one source this gives back.
 */

import type { AgentInfo, AgentStore, RunView } from "../agents/index.ts";
import { isWorking } from "../agents/index.ts";
import type { Compositor } from "../compositor/index.ts";
import { type AwakeApp, awakeApps, keepAwake as desktopHolds } from "../inhibit/index.ts";
import {
  type HoldingApp,
  type KeepAwakeRuntime,
  type KeepAwakeSource,
  KeptStore,
  keptFile,
  type RunRef,
  type RunSource,
  startKeepAwake,
} from "../keepawake/index.ts";
import { type Notifications, SHELL_SENDER } from "../notifications/index.ts";
import { hasLidSwitch, powerOffReason } from "../power/index.ts";
import type { Entry } from "../shared/app-entries/index.ts";
import { iconPath } from "../shared/apps/index.ts";
import { logindLocks } from "../shared/logind/index.ts";
import type { AgentBasics, Handoff } from "./agents.ts";
import type { Catalog } from "./apps.ts";
import type { Desktops } from "./desktop.ts";
import type { Look } from "./look.ts";
import type { LateParts } from "./parts.ts";
import type { Late, Services } from "./services.ts";
import type { Stores } from "./session.ts";
import type { SettingsWindows } from "./settings.ts";
import type { Guards, SystemStores } from "./system.ts";

interface KeepAwakeNeeds {
  compositor: Compositor | null;
  look: Look;
  desktops: Desktops;
  guards: Guards;
  system: SystemStores;
  stores: Stores;
  notifications: Notifications;
  basics: AgentBasics;
  handoff: Handoff;
  catalog: Pick<Catalog, "installedApp">;
  settingsWindows: SettingsWindows;
  services: Services;
  late: Late<LateParts>;
}

/** One line in the session's log for what Keep Awake did by itself, so a laptop's log says why it slept or stayed dark. */
const said = (line: string): void => console.error(`dashi-shell: keep awake: ${line}`);

/** A folder's last name ("lisbon"), for an agent's row. */
const folderOf = (detail: string | undefined): string | null => {
  const last = detail
    ?.split("/")
    .filter((part) => part !== "")
    .at(-1);
  return last && !detail?.includes(" ") ? last : null;
};

/** The agents in sight in the agents' panel and the launcher's runs at work, as Keep Awake waits for them. */
export function runSource(
  agents: Pick<AgentStore, "subscribe" | "getSnapshot">,
  runs: { subscribe(listener: () => void): () => void; getSnapshot(): readonly RunView[] },
): RunSource {
  const inSight = (agent: AgentInfo): boolean => agent.quiet !== true && agent.task === undefined;
  return {
    runs: (): RunRef[] => [
      ...agents
        .getSnapshot()
        .filter(inSight)
        .map((agent) => ({ id: `agent:${agent.id}`, name: agent.name, where: folderOf(agent.detail) })),
      ...runs
        .getSnapshot()
        .filter(isWorking)
        .map((run) => ({ id: `run:${run.id}`, name: run.harnessName, where: null })),
    ],
    running: (id) => {
      if (id.startsWith("agent:")) return agents.getSnapshot().some((agent) => `agent:${agent.id}` === id);
      return runs.getSnapshot().some((run) => `run:${run.id}` === id && isWorking(run));
    },
    subscribe: (listener) => {
      const stops = [agents.subscribe(listener), runs.subscribe(listener)];
      return () => {
        for (const stop of stops) stop();
      };
    },
  };
}

/** The apps holding the computer awake, named and pictured as the Dock does. */
function holdingApps(installedApp: (appId: string) => Entry | undefined): HoldingApp[] {
  const apps: AwakeApp[] = awakeApps(desktopHolds().awake(), (appId) => installedApp(appId)?.name ?? "");
  return apps.map((app) => ({ name: app.name, reason: app.reason, icon: (app.appId && installedApp(app.appId)?.icon) || null }));
}

/** Its on-state, kept for this login session so a shell restart finds it on (keepawake/kept.ts, D1490). */
function keptStore(): KeptStore | null {
  const path = keptFile(process.env);
  return path ? new KeptStore(path) : null;
}

function wire(needs: KeepAwakeNeeds): KeepAwakeRuntime {
  const { compositor, look, desktops, guards, system, stores, notifications, basics, handoff, late } = needs;
  const devLid = process.env.DASHI_LID !== undefined && process.env.DASHI_LID !== "";
  return startKeepAwake({
    takeLock: powerOffReason() === null ? logindLocks() : null,
    holds: desktopHolds(),
    lid: desktops.lid && (devLid || hasLidSwitch()) ? desktops.lid : null,
    outputs: compositor
      ? { list: () => compositor.outputs(), onChange: (listener) => compositor.on((event) => event.event === "outputs-changed" && listener()) }
      : null,
    battery: { get: () => system.system.store.getSnapshot().battery, subscribe: (listener) => system.system.store.subscribe(listener) },
    settings: {
      get: () => stores.settingsStore.getSnapshot().data.keepAwake,
      subscribe: (listener) => stores.settingsStore.subscribe(listener),
      saveLid: (on) => stores.settingsStore.patch("keepAwake", { lid: on }),
    },
    lock: () => void guards.lockScreen?.lock(),
    dark: (dark) => {
      said(dark ? "the lid is shut with no monitor: locked, every screen held dark, the session running" : "the screens are back");
      void (look.idle ? look.idle.holdDark(dark) : compositor?.power({ on: !dark }).catch(() => {}));
    },
    sleep: () => {
      said("it ended with the lid shut and no monitor: asking to sleep");
      void guards.power.suspend();
    },
    say: (line) => {
      said(line);
      notifications.store.notify(
        {
          appName: "Keep Awake",
          appIcon: iconPath("keep-awake"),
          summary: "Keep Awake",
          body: line,
          actions: [],
          urgency: "normal",
          expireTimeout: -1,
          imagePath: "",
          desktopEntry: "",
          category: "dashi.keep-awake",
          transient: false,
          resident: false,
          // It stopped: the bean is quiet, as its guards' lines are drawn (caffeine/guards.png, D1006).
          quiet: true,
        },
        0,
        SHELL_SENDER,
      );
    },
    runs: runSource(basics.agentStore, handoff.handoffShell.service.runs),
    downloads: async () => (await late.peek("agents")?.downloads()) ?? null,
    kept: keptStore(),
    log: said,
  });
}

/** Keep Awake, running: what the bar, its menu, Control Center, Settings and the agents' tool read and do. */
export function startKeepAwakePiece(needs: KeepAwakeNeeds): KeepAwakeSource {
  const runtime = wire(needs);
  const { keepAwake } = runtime;
  needs.services.add("Keep Awake", () => runtime.close());
  const holds = desktopHolds();
  const source: KeepAwakeSource = {
    subscribe: (listener) => {
      const stops = [keepAwake.subscribe(listener), holds.subscribe(listener)];
      return () => {
        for (const stop of stops) stop();
      };
    },
    getSnapshot: keepAwake.getSnapshot,
    apps: () => holdingApps(needs.catalog.installedApp),
    actions: {
      turnOn: (until) => keepAwake.turnOn(until),
      turnOff: () => keepAwake.turnOff(),
      setLid: (on) => keepAwake.setLid(on),
      allowSleep: () => keepAwake.allowSleep(),
      settings: () => {
        needs.late.peek("menus")?.close();
        needs.settingsWindows.settingsApp.open("battery", "keep-awake");
      },
    },
    refresh: runtime.refreshDownloads,
  };
  needs.late.set("keepAwake", { source, controller: keepAwake });
  return source;
}
