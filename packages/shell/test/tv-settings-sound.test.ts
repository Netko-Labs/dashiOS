/** The TV's Settings › Sound (docs/tv/design.md, "Settings"; decisions.md D1759): the volume, Dashi's voice and where sound plays. */

import { expect, test } from "bun:test";
import { SoundPart, SpeechSlot, steppedLevel, volumeWords } from "../src/television/lib/settings/sound.ts";
import type { ModelsView } from "../src/voice/index.ts";

const SPEAK = { id: "speak", name: "Speaking", about: "", credit: "", basic: true, bytes: 334_932_491, have: 0, installed: false };

function sound(level: { level: number; muted: boolean } | null = { level: 0.43, muted: false }) {
  const told: string[] = [];
  let view: ModelsView = { service: "ready", sets: [SPEAK], fetching: null, error: null, voices: [], defaultVoice: "af_heart" };
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  const models = {
    subscribe,
    getSnapshot: () => view,
    refresh: async () => {},
    fetch: async (sets?: readonly string[]) => void told.push(`fetch ${sets}`),
    pause: async () => void told.push("pause"),
    remove: async (sets?: readonly string[]) => void told.push(`remove ${sets}`),
  };
  const speech = new SpeechSlot();
  const outputs = [
    { id: 1, label: "The TV", current: true },
    { id: 2, label: "Headphones", current: false },
  ];
  const part = new SoundPart({
    outputs: { subscribe, getSnapshot: () => ({ outputs }) as never, choose: async (id: number) => void told.push(`choose ${id}`) },
    levels: { subscribe, getSnapshot: () => ({ output: level, input: null }), setLevel: async (_side, at) => void told.push(`level ${at}`) },
    speech,
  });
  const line = (id: string) => part.lines().find((each) => each.id === id);
  const set = (change: Partial<ModelsView>) => {
    view = { ...view, ...change };
    for (const listener of listeners) listener();
  };
  return { part, speech, models, told, line, set };
}

test("the volume says its percent, steps a tenth, and stops at either end", () => {
  expect(volumeWords({ level: 0.43, muted: false })).toBe("43%");
  expect(volumeWords({ level: 0.43, muted: true })).toBe("Muted");
  expect(volumeWords(null)).toBe("No sound");
  expect([steppedLevel(0.43, 1), steppedLevel(0.43, -1), steppedLevel(1, 1), steppedLevel(0.04, -1)]).toEqual([0.5, 0.3, 1, 0]);
  const { part, told, line } = sound();
  expect(line("volume")).toMatchObject({ words: "43%", acts: true });
  part.step("volume", 1);
  part.step("sound", 1);
  expect(told).toEqual(["level 0.5", "choose 2"]);
  expect(sound(null).line("volume")?.acts).toBe(false);
});

test("Dashi's voice waits for the voice, is got with Center, says its progress, and is removed only on a second Center", () => {
  const { part, speech, models, told, line, set } = sound();
  expect(line("voice")).toMatchObject({ words: "Looking…", acts: false });
  speech.fill(models);
  expect(line("voice")).toMatchObject({ words: "Not on this TV · 335 MB", acts: true, asks: true });
  part.step("voice", 1);
  set({ fetching: { received: 100_000_000, bytes: 334_932_491, sets: ["speak"] } });
  expect(line("voice")?.words).toBe("Getting it · 30%");
  part.step("voice", 1);
  set({ fetching: null, sets: [{ ...SPEAK, have: SPEAK.bytes, installed: true }] });
  expect(line("voice")?.words).toBe("On this TV · 335 MB");
  part.step("voice", 1);
  expect(line("voice")?.words).toBe("Center again removes 335 MB");
  expect(told).toEqual(["fetch speak", "pause"]);
  part.step("voice", 1);
  expect(told).toEqual(["fetch speak", "pause", "remove speak"]);
  set({ service: "missing" });
  expect(line("voice")).toMatchObject({ words: "Voice isn't running", acts: false });
});
