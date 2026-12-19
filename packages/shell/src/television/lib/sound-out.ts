/**
 * A TV's sound comes out of the TV (decisions.md D1733): when the TV's session starts, and whenever a screen's sound
 * output comes (the TV turned on, its cable put in), that output is made the default unless the default is a screen's
 * already. A computer's own speaker is never chosen over it; a choice the person makes later in Settings stands until a
 * screen's output comes again. The shell's choice, carried out with PipeWire's default (sound/store.ts).
 *
 * On a TV an output is heard once chosen (D1752): a socket with nothing in it (the mini's headphones) isn't offered,
 * and the one chosen is unmuted, since a TV's Settings has no mute to find.
 */

import type { SoundState, SoundStore } from "../../sound/index.ts";
import type { Run } from "../../system/index.ts";

export type SoundOutputs = Pick<SoundStore, "subscribe" | "getSnapshot" | "choose">;

/**
 * The outputs a TV offers: those plugged in, and each chosen one unmuted. `run` is null on a development run, where
 * nothing is written to the host's sound.
 */
export function tvOutputs(store: SoundOutputs, run: Run | null): SoundOutputs {
  let seen: SoundState | null = null;
  let offered: SoundState = store.getSnapshot();
  return {
    subscribe: (listener) => store.subscribe(listener),
    getSnapshot: () => {
      const state = store.getSnapshot();
      if (state !== seen) {
        seen = state;
        offered = { ...state, outputs: state.outputs.filter((output) => output.unplugged !== true) };
      }
      return offered;
    },
    choose: async (id) => {
      await store.choose(id);
      if (run && store.getSnapshot().outputs.some((output) => output.id === id && output.current)) {
        await run(["wpctl", "set-mute", String(id), "0"]);
      }
    },
  };
}

/** Starts following the outputs; returns the stop. */
export function preferScreenSound(store: SoundOutputs): () => void {
  /** The screens' outputs as last listed, by id: only one that wasn't there is chosen. */
  let before: ReadonlySet<number> = new Set();
  const look = (state: SoundState): void => {
    if (state.available !== true) return;
    const screens = state.outputs.filter((output) => output.kind === "display");
    const fresh = screens.find((output) => !before.has(output.id));
    before = new Set(screens.map((output) => output.id));
    const current = state.outputs.find((output) => output.current);
    if (!fresh || current?.kind === "display") return;
    void store.choose(fresh.id).catch((error) => console.error("dashi-shell: the TV's sound couldn't go to the screen:", error));
  };
  look(store.getSnapshot());
  return store.subscribe(() => look(store.getSnapshot()));
}
