import { describe, expect, test } from "bun:test";
import type { SoundState } from "../src/sound/index.ts";
import { preferScreenSound, tvOutputs } from "../src/television/lib/sound-out.ts";
import { settle } from "./support/time.ts";

describe("a TV's sound from the screen", () => {
  function outputs(initial: SoundState) {
    let state = initial;
    const listeners = new Set<() => void>();
    const chosen: number[] = [];
    return {
      chosen,
      store: {
        subscribe: (listener: () => void) => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
        getSnapshot: () => state,
        choose: async (id: number) => {
          chosen.push(id);
          state = { ...state, outputs: state.outputs.map((output) => ({ ...output, current: output.id === id })) };
          for (const listener of listeners) listener();
        },
      },
      set(next: SoundState) {
        state = next;
        for (const listener of listeners) listener();
      },
    };
  }
  const speaker = { id: 1, label: "Speaker", current: true, kind: "speaker" as const };
  const hdmi = { id: 8, label: "HDMI / DisplayPort", current: false, kind: "display" as const };

  test("at the start the screen's output is made the default, over the computer's speaker", async () => {
    const sound = outputs({ available: true, outputs: [speaker, hdmi], failed: null });
    const stop = preferScreenSound(sound.store);
    await settle();
    expect(sound.chosen).toEqual([8]);
    stop();
  });

  test("the person's later choice stands, until a screen's output comes again", async () => {
    const sound = outputs({ available: null, outputs: [], failed: null });
    preferScreenSound(sound.store);
    sound.set({ available: true, outputs: [speaker], failed: null });
    expect(sound.chosen).toEqual([]);
    sound.set({ available: true, outputs: [speaker, hdmi], failed: null });
    expect(sound.chosen).toEqual([8]);
    // The person chose the speaker in Settings: it stays.
    sound.set({
      available: true,
      outputs: [
        { ...speaker, current: true },
        { ...hdmi, current: false },
      ],
      failed: null,
    });
    expect(sound.chosen).toEqual([8]);
    // The TV went off and came back: its output is new again.
    sound.set({ available: true, outputs: [{ ...speaker, current: true }], failed: null });
    sound.set({
      available: true,
      outputs: [
        { ...speaker, current: true },
        { ...hdmi, id: 12 },
      ],
      failed: null,
    });
    expect(sound.chosen).toEqual([8, 12]);
  });

  test("a screen's output that is the default already is left alone", () => {
    const sound = outputs({
      available: true,
      outputs: [
        { ...speaker, current: false },
        { ...hdmi, current: true },
      ],
      failed: null,
    });
    preferScreenSound(sound.store);
    expect(sound.chosen).toEqual([]);
  });
  const headphones = { id: 9, label: "External Headphones", current: false, kind: "headphones" as const, unplugged: true as const };

  test("a TV doesn't offer a socket with nothing in it", () => {
    const sound = outputs({ available: true, outputs: [speaker, headphones, hdmi], failed: null });
    const offered = tvOutputs(sound.store, null);
    expect(offered.getSnapshot().outputs.map((output) => output.id)).toEqual([1, 8]);
    expect(offered.getSnapshot()).toBe(offered.getSnapshot());
  });

  test("an output chosen on a TV is unmuted, and nothing is written on a development run", async () => {
    const sound = outputs({ available: true, outputs: [speaker, hdmi], failed: null });
    const ran: string[][] = [];
    await tvOutputs(sound.store, async (command) => {
      ran.push([...command]);
      return "";
    }).choose(8);
    expect(ran).toEqual([["wpctl", "set-mute", "8", "0"]]);
    await tvOutputs(sound.store, null).choose(1);
    expect(sound.chosen).toEqual([8, 1]);
  });
});
