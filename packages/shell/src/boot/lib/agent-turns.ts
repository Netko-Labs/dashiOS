/**
 * The agents' turns as the shell keeps them (../agents.ts): every "Your turn" is tracked in one store, TurnWatch, as
 * it goes up and down, so the menu bar's chip (D1130), the agents' panel (D1131) and the launcher's Now read the same
 * list; the window each waits on is named once the compositor says its title. The panel's Done counts only from the
 * person's own press on the popover's layer, and its words bring the window forward.
 */

import type { TurnDone } from "../../agent-sheets/index.ts";
import type { AgentUi, Turn, TurnWatch } from "../../agents/index.ts";
import type { PanelTurns } from "../../agents-panel/index.ts";
import type { Compositor } from "../../compositor/index.ts";

/** The turns as the agents' panel takes them: the store, Done, and the window brought forward. */
export type PanelTurnSource = PanelTurns & { done(agent: number): void; show(turn: Turn): void };

/** Every turn the agents' UI shows goes through `watch`, and its window gets its name there. */
export function trackTurns(agentUi: Pick<AgentUi, "turn">, watch: TurnWatch, compositor: Pick<Compositor, "windows"> | null): void {
  const show = agentUi.turn;
  agentUi.turn = (turn, signal) => {
    const shown = watch.track(turn, show(turn, signal));
    if (turn.window !== undefined && compositor)
      void compositor
        .windows()
        .then((windows) => {
          const window = windows.find((each) => each.id === turn.window);
          if (window) watch.name(turn.agent, window.title || window.appId);
        })
        .catch(() => {});
    return shown;
  };
}

/** The turns as the agents' panel lists them: the store, Done on `layer` (the person's own press), the window forward. */
export function panelTurns(watch: TurnWatch, ui: TurnDone, compositor: Pick<Compositor, "focus"> | null, layer: string): PanelTurnSource {
  return {
    subscribe: watch.subscribe,
    getSnapshot: watch.getSnapshot,
    done: (agent: number) => ui.turnDone(agent, layer),
    show: (turn: Turn) => {
      if (turn.window !== undefined) compositor?.focus({ window: turn.window }).catch(() => {});
    },
  };
}
