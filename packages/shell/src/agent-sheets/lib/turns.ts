/**
 * "Your turn": an agent handed a window to the person (hand_over) and waits
 * until they press Done. Nothing is laid over the work (decisions.md D1130):
 * the menu bar says it, in a chip beside the agents' mark (menubar/lib/turn-chip.tsx,
 * which reads the turns from TurnWatch), and the window it waits on wears a
 * ring of attention's pink, drawn by the compositor around that window
 * whatever has the keyboard (IPC `window-rings`), until Done. The agent is
 * paused and its pictures blank that window meanwhile. Done counts only when
 * the person's own hands pressed it, never an agent's (`input-origin`).
 */

import { RISTRETTO } from "@dashios/ui";
import { personAnswered, type Turn } from "../../agents/index.ts";

/**
 * The ring round the window an agent waits on: pink's deep tone (CO-15), the attention fill the mark wears under
 * white, which holds 4.5:1 on a white window and on a black one alike, so one colour serves both modes.
 */
export const TURN_RING = { color: RISTRETTO.pink.deep.words, width: 2.5 } as const;

type InputOrigin = Parameters<typeof personAnswered>[0];
/** The compositor's `window-rings`: the whole list each time. */
export type Rings = (params: { rings: { window: number; color: string; width: number }[] }) => Promise<unknown>;

export interface Turns {
  /** Wait for the person: true once they press Done, false when the turn is taken down. */
  start(turn: Turn, signal: AbortSignal | undefined): Promise<boolean>;
  end(agent: number, done: boolean): void;
  /** Done was pressed on the layer `namespace` (the menu bar's): it counts only if the person's own hands pressed it. */
  done(agent: number, namespace: string): void;
  /** Every turn goes. */
  endAll(): void;
}

/** The rings for the windows the turns wait on, one each. */
export function ringsFor(windows: Iterable<number | undefined>): { window: number; color: string; width: number }[] {
  const ringed = new Set<number>();
  for (const window of windows) if (window !== undefined) ringed.add(window);
  return [...ringed].map((window) => ({ window, color: TURN_RING.color, width: TURN_RING.width }));
}

/** The turns waiting on the person, one per agent: Done (true) or taken down (false). */
export function createTurns(inputOrigin: InputOrigin, rings?: Rings): Turns {
  const turns = new Map<number, { window: number | undefined; finish(done: boolean): void }>();
  const ring = () =>
    void rings?.({ rings: ringsFor([...turns.values()].map((turn) => turn.window)) }).catch((error) =>
      console.error("dashi-shell: the window an agent waits on could not be ringed:", error),
    );
  const end = (agent: number, done: boolean) => {
    const turn = turns.get(agent);
    if (!turn) return;
    turns.delete(agent);
    ring();
    turn.finish(done);
  };
  return {
    start(turn, signal) {
      end(turn.agent, false);
      if (signal?.aborted) return Promise.resolve(false);
      signal?.addEventListener("abort", () => end(turn.agent, false), { once: true });
      return new Promise((resolve) => {
        turns.set(turn.agent, { window: turn.window, finish: resolve });
        ring();
      });
    },
    end,
    done(agent, namespace) {
      void personAnswered(inputOrigin, namespace).then((person) => {
        if (person) end(agent, true);
        else console.error("dashi-shell: a “Your turn” Done did not come from the person; it was ignored");
      });
    },
    endAll() {
      for (const agent of [...turns.keys()]) end(agent, false);
    },
  };
}
