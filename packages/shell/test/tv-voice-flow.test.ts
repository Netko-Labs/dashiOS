import { describe, expect, test } from "bun:test";
import { HEARD_WAIT_MS, LISTEN_MAX_MS, OFFER_MS, RESULT_MS, VoiceFlow } from "../src/television/lib/voice/flow.ts";
import type { Outcome } from "../src/television/lib/voice/types.ts";
import type { VoiceEvent } from "../src/voice/index.ts";
import { fakeClockEachTest } from "./support/time.ts";

const clock = fakeClockEachTest();

interface Rig {
  flow: VoiceFlow;
  calls: Array<{ method: string; params?: Record<string, unknown> }>;
  send: (event: VoiceEvent) => void;
  ducks: string[];
  acted: string[];
}

function rig(options: { outcome?: Outcome; speak?: boolean; replies?: Record<string, unknown>; refuse?: Record<string, string> } = {}): Rig {
  const listeners = new Set<(event: VoiceEvent) => void>();
  const calls: Rig["calls"] = [];
  const ducks: string[] = [];
  const acted: string[] = [];
  const voice = {
    call: async (method: string, params?: Record<string, unknown>) => {
      calls.push({ method, ...(params ? { params } : {}) });
      const refused = options.refuse?.[method];
      if (refused) throw new Error(refused);
      if (method === "speak") return { id: 7 };
      return options.replies?.[method] ?? {};
    },
    on: (listener: (event: VoiceEvent) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const flow = new VoiceFlow({
    voice,
    act: async (heard) => {
      acted.push(heard);
      return options.outcome ?? { kind: "done", outcome: "Opening Library", app: "dev.dashi.library" };
    },
    duck: {
      down: async () => void ducks.push("down"),
      up: async () => void ducks.push("up"),
    },
    microphone: "remote",
    speech: async () => ({ here: options.speak ?? true, bytes: 334_932_491 }),
  });
  const send = (event: VoiceEvent): void => {
    for (const listener of listeners) listener(event);
  };
  return { flow, calls, ducks, acted, send };
}

const phase = (r: Rig) => r.flow.getSnapshot().phase;

describe("Siri held", () => {
  test("listens on the remote's microphone, showing the words and the loudness, and turns down what plays", async () => {
    const r = rig();
    r.flow.press();
    await clock.advance(0);
    expect(r.calls[0]).toEqual({ method: "listen", params: { microphone: "remote", partials: true, language: "en" } });
    expect(phase(r)).toEqual({ kind: "listening", words: "", level: 0 });
    expect(r.ducks).toEqual(["down"]);
    r.send({ event: "level", level: 0.4 });
    r.send({ event: "partial", text: "Open" });
    expect(phase(r)).toEqual({ kind: "listening", words: "Open", level: 0.4 });
  });

  test("let go: the words, then what came of them for a few seconds, then the band goes and the sound comes back", async () => {
    const r = rig({ replies: { "listen.stop": { text: "Open Library.", speech_ms: 900 } } });
    r.flow.press();
    r.send({ event: "partial", text: "Open Library" });
    r.flow.release();
    expect(phase(r)).toEqual({ kind: "working", words: "Open Library" });
    await clock.advance(0);
    expect(r.acted).toEqual(["Open Library."]);
    expect(phase(r)).toEqual({ kind: "done", words: "Open Library.", outcome: "Opening Library", app: "dev.dashi.library" });
    await clock.advance(RESULT_MS - 100);
    expect(phase(r)?.kind).toBe("done");
    await clock.advance(100);
    expect(phase(r)).toBeNull();
    expect(r.ducks).toEqual(["down", "up"]);
  });

  test("the remote's own end gives the words as `heard`; the stop that follows is refused and changes nothing", async () => {
    const r = rig({ refuse: { "listen.stop": "Voice is not listening." } });
    r.flow.press();
    r.send({ event: "heard", text: "Pause.", speech_ms: 500, ended: "release" });
    r.flow.release();
    await clock.advance(0);
    expect(r.acted).toEqual(["Pause."]);
  });

  test("nothing heard: I didn't catch that", async () => {
    const r = rig({ replies: { "listen.stop": { text: "", speech_ms: 0 } } });
    r.flow.press();
    r.flow.release();
    await clock.advance(0);
    expect(phase(r)).toEqual({ kind: "missed", words: "", why: undefined, hint: undefined });
    expect(r.acted).toEqual([]);
    await clock.advance(RESULT_MS);
    expect(phase(r)).toBeNull();
  });

  test("no words ever come: the band gives up rather than hang", async () => {
    const r = rig({ replies: { "listen.stop": new Promise(() => {}) } });
    r.flow.press();
    r.flow.release();
    await clock.advance(HEARD_WAIT_MS);
    expect(phase(r)?.kind).toBe("missed");
    await clock.advance(RESULT_MS);
    expect(phase(r)).toBeNull();
    expect(r.ducks).toEqual(["down", "up"]);
  });

  test("held too long, it is let go of", async () => {
    const r = rig();
    r.flow.press();
    await clock.advance(LISTEN_MAX_MS);
    expect(phase(r)?.kind).toBe("working");
    expect(r.calls.map((call) => call.method)).toEqual(["listen", "listen.stop"]);
  });

  test("the remote's microphone missing, or no listening models: a sentence on the band", async () => {
    const remote = rig({ refuse: { listen: "The remote's microphone isn't here: no Siri Remote service is running." } });
    remote.flow.press();
    await clock.advance(0);
    expect(phase(remote)).toMatchObject({ kind: "missed", why: "The remote's microphone isn't here: no Siri Remote service is running." });
    const models = rig({ refuse: { listen: "Voice's listening models aren't here: fetch them first." } });
    models.flow.press();
    await clock.advance(0);
    expect(phase(models)).toMatchObject({ kind: "missed", why: "Dashi can't listen yet: its listening models aren't on this TV." });
  });

  test("a wish no rule knows comes back as the agent's seam has it", async () => {
    const r = rig({ outcome: { kind: "missed", why: "I can’t do that yet.", hint: "Try …" }, replies: { "listen.stop": { text: "Book a table." } } });
    r.flow.press();
    r.flow.release();
    await clock.advance(0);
    expect(phase(r)).toEqual({ kind: "missed", words: "Book a table.", why: "I can’t do that yet.", hint: "Try …" });
  });

  test("Siri again while the band shows something listens afresh", async () => {
    const r = rig({ replies: { "listen.stop": { text: "Open Library." } } });
    r.flow.press();
    r.flow.release();
    await clock.advance(0);
    r.flow.press();
    expect(phase(r)?.kind).toBe("listening");
    await clock.advance(RESULT_MS);
    expect(phase(r)?.kind).toBe("listening");
    expect(r.ducks).toEqual(["down"]);
  });
});

describe("answers", () => {
  const answer: Outcome = { kind: "answer", answer: "It’s nine forty.", card: undefined };

  test("said aloud, each word lit as it is said, and the band stays until Dashi stops speaking", async () => {
    const r = rig({ outcome: answer, replies: { "listen.stop": { text: "What time is it?" } } });
    r.flow.press();
    r.flow.release();
    await clock.advance(0);
    expect(r.calls.at(-1)).toEqual({ method: "speak", params: { text: "It’s nine forty.", language: "en" } });
    r.send({
      event: "sentence",
      id: 7,
      index: 0,
      text: "It’s nine forty.",
      ms: 1200,
      words: [
        { text: "It’s", start: 30, end: 200 },
        { text: "nine", start: 250, end: 600 },
        { text: "forty.", start: 650, end: 1150 },
      ],
    });
    expect(phase(r)).toMatchObject({ kind: "answer", said: 0 });
    await clock.advance(300);
    expect(phase(r)).toMatchObject({ kind: "answer", said: 2 });
    await clock.advance(400);
    expect(phase(r)).toMatchObject({ kind: "answer", said: 3 });
    await clock.advance(10_000);
    expect(phase(r)?.kind).toBe("answer");
    r.send({ event: "spoken", id: 7, reason: "done" });
    await clock.advance(RESULT_MS / 2);
    expect(phase(r)).toBeNull();
    expect(r.ducks).toEqual(["down", "up"]);
  });

  test("without Dashi's voice: shown, said so, and its fetch offered once; fetched only when the person says so", async () => {
    const r = rig({ outcome: answer, speak: false, replies: { "listen.stop": { text: "What time is it?" } } });
    r.flow.press();
    r.flow.release();
    await clock.advance(0);
    expect(phase(r)).toMatchObject({ kind: "answer", said: 3, note: "Dashi’s voice isn’t on this TV yet" });
    expect(r.flow.getSnapshot().offer).toEqual({ bytes: 334_932_491 });
    expect(r.calls.some((call) => call.method === "fetch" || call.method === "speak")).toBe(false);
    r.flow.answerOffer(true);
    await clock.advance(0);
    expect(r.calls.at(-1)).toEqual({ method: "fetch", params: { sets: ["speak"] } });
    expect(phase(r)?.kind).toBe("done");
    // A second answer is only shown: the offer was made this session.
    r.flow.press();
    r.flow.release();
    await clock.advance(0);
    expect(r.flow.getSnapshot().offer).toBeNull();
  });

  test("an offer left unanswered goes with the band", async () => {
    const r = rig({ outcome: answer, speak: false, replies: { "listen.stop": { text: "What time is it?" } } });
    r.flow.press();
    r.flow.release();
    await clock.advance(OFFER_MS);
    expect(r.flow.getSnapshot()).toEqual({ phase: null, card: null, offer: null, chip: null, ask: null });
  });
});
