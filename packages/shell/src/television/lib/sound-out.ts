/**
 * A TV's sound comes out of the TV (decisions.md D1733): when the TV's session starts, and whenever a screen's sound
 * output comes (the TV turned on, its cable put in), that output is made the default unless the default is a screen's
 * already. A computer's own speaker is never chosen over it; a choice the person makes later in Settings stands until a
 * screen's output comes again. The shell's choice, carried out with PipeWire's default (sound/store.ts).
 */

import type { SoundState, SoundStore } from "../../sound/index.ts";

export type SoundOutputs = Pick<SoundStore, "subscribe" | "getSnapshot" | "choose">;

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
