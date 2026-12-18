/**
 * What the menu bars are built from (../bars.tsx): a bar's status sources on
 * one screen, what Dashi's mark, the jobs and the field need of the session
 * (menubar/start-pill.tsx), and the voice chip's source.
 */

import type { ReactElement } from "react";
import { panelTasks, withPanelTasks } from "../../agents-panel/index.ts";
import type { BarPill, MenuBarProps } from "../../menubar/index.ts";

/** What a bar's status side is built from: its props, less the app's own. */
type StatusSources = Omit<MenuBarProps, "apps" | "toplevels" | "appMenus" | "installed" | "voice">;

import type { PillHub } from "../../shared/pill/index.ts";
import type { ChipSource, VoiceParts } from "../../voice/index.ts";
import type { BarsNeeds } from "../bars.tsx";

/** What the bars' chip reads of the voice: the one object for every bar. It stops showing once the capsule piece takes voice commands: the capsule says the same words. */
const chipSources = new WeakMap<VoiceParts, ChipSource>();
export function chipSource(talking: VoiceParts, hub: PillHub): ChipSource {
  const made = chipSources.get(talking);
  if (made) return made;
  const { voice } = talking;
  let capsule = false;
  // Asking for no ask's card changes nothing; it only says whether anyone handles the port.
  const capsuleShows = (): boolean => {
    capsule ||= hub.voiceCommands.send({ do: "open-ask", id: "" });
    return capsule;
  };
  const source: ChipSource = {
    subscribe: voice.subscribe,
    getSnapshot: () => (voice.getSnapshot() !== null && capsuleShows() ? null : voice.getSnapshot()),
    level: voice.level,
    stop: () => voice.stop(),
    go: talking.go,
  };
  chipSources.set(talking, source);
  return source;
}

/** The launcher, where a plan with no card is answered. */
function showLauncher(late: BarsNeeds["late"]): void {
  if (!late.peek("overlays")?.has("launcher")) late.peek("launcher")?.open();
}

/** A task's plan waits for a yes: its card (the capsule piece's) when there is one, else the launcher. */
function answerTask(late: BarsNeeds["late"], task: string): void {
  const hub = late.get("pill");
  const ask = hub.asks.getSnapshot().find((each) => each.kind === "permission" && each.task === task);
  if (ask && hub.voiceCommands.send({ do: "open-ask", id: ask.id })) return;
  late.peek("menus")?.controller.close();
  showLauncher(late);
}

/** The agents' panel, with the launcher's Ask tasks as cards in it too (a click on a task's capsule in the bar opens it there). */
export function agentsPanelWithTasks<Props>(
  panel: ((props: Props) => ReactElement) | undefined,
  late: BarsNeeds["late"],
): ((props: Props) => ReactElement) | undefined {
  return withPanelTasks(
    panel,
    panelTasks(
      () => late.peek("askAgents")?.tasks ?? null,
      (task) => answerTask(late, task),
    ),
  );
}

/** What the bars are given of Dashi's own agent (menubar/pill.ts): its persona, and which of its connections are in front of the person. */
export function barPill(late: BarsNeeds["late"]): BarPill {
  return {
    hub: late.get("pill"),
    foreground: (task) => {
      const assistant = late.peek("assistant");
      return assistant !== undefined && assistant.talk.id === task && !assistant.background(task);
    },
    background: (task) => late.peek("assistant")?.background(task) === true,
  };
}

/** The menu bar's layer: Done in its "Your turn" chip counts only if the person pressed there (input-origin). */
export const BAR_NAMESPACE = "dashi.menubar";

/** The agents' "Your turn" for the bar's chip (menubar/lib/turn-chip.tsx): the turns waiting, Done, and their window. */
function barTurns(needs: BarsNeeds): NonNullable<StatusSources["turns"]> {
  const { turnWatch, agentUi } = needs.agents;
  return {
    subscribe: turnWatch.subscribe,
    getSnapshot: turnWatch.getSnapshot,
    done: (agent) => agentUi.turnDone(agent, BAR_NAMESPACE),
    show: (turn) => {
      if (turn.window !== undefined) needs.compositor?.focus({ window: turn.window }).catch(() => {});
    },
  };
}

/** What a bar's status side is built from, on that screen. */
export function barSources(needs: BarsNeeds, output: string | undefined, pill: BarPill): StatusSources {
  const { stores, programs, late } = needs;
  return {
    turns: barTurns(needs),
    agents: needs.agents.agentStore,
    alone: needs.agents.alone,
    capture: needs.guards.screenCapture,
    ...(needs.screenshots.tools ? { recorder: needs.screenshots.tools.recorder } : {}),
    system: needs.system.system.store,
    menus: needs.menus.controller,
    extras: programs.extras,
    settings: stores.settingsStore,
    ...(output === undefined ? {} : { output }),
    runs: needs.handoff.handoffShell.service.runs,
    mixer: needs.mixer,
    keepAwake: needs.keepAwake,
    pill,
    onTip: (tip) => needs.barTips.show(tip),
    reduceMotion: () => needs.look.state.reduceMotion,
    accessible: () => late.get("launcherAccess").accessible,
  };
}
