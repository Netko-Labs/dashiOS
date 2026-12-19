import { describe, expect, test } from "bun:test";
import type { SpokenAnswer } from "../src/agents/index.ts";
import { TvAsks } from "../src/television/lib/agent/asks.ts";
import { tvMachine } from "../src/television/lib/agent/desktop.ts";
import { answerOutcome, TvHears } from "../src/television/lib/agent/words.ts";
import { AGENT_BAND_MS, CHIP_WORDS, RESULT_MS, VoiceFlow } from "../src/television/lib/voice/flow.ts";
import type { Outcome } from "../src/television/lib/voice/types.ts";
import { fakeClockEachTest } from "./support/time.ts";

const clock = fakeClockEachTest();

const who = { name: "Dashi", detail: "", claims: null, remote: false };

/** A flow whose words are `heard` and whose agent is held until `finish` is called. */
function agentRig(heard: string) {
  const ducks: string[] = [];
  const stopped: string[] = [];
  let finish: (outcome: Outcome) => void = () => {};
  let progress: (note: string) => void = () => {};
  const flow = new VoiceFlow({
    voice: { call: async (method) => (method === "listen.stop" ? { text: heard } : method === "speak" ? { id: 1 } : {}), on: () => () => {} },
    act: (_heard, told) => {
      progress = told;
      told("Asking Claude");
      return new Promise((resolve) => (finish = resolve));
    },
    duck: { down: async () => void ducks.push("down"), up: async () => void ducks.push("up") },
    microphone: "remote",
    speech: async () => ({ here: false, bytes: 0 }),
    stopAgent: () => void stopped.push("stop"),
  });
  return { flow, ducks, stopped, finish: (outcome: Outcome) => finish(outcome), progress: (note: string) => progress(note) };
}

describe("an agent at work on a TV", () => {
  test("its note shows on the band; past a while the band goes, the chip stays, and what came of it brings the band back", async () => {
    const r = agentRig("What's the weather in Bogotá?");
    r.flow.press();
    r.flow.release();
    await clock.advance(0);
    expect(r.flow.getSnapshot().phase).toEqual({ kind: "agent", words: "What's the weather in Bogotá?", note: "Asking Claude" });
    r.progress("Looking it up");
    expect(r.flow.getSnapshot().phase).toEqual({ kind: "agent", words: "What's the weather in Bogotá?", note: "Looking it up" });
    await clock.advance(AGENT_BAND_MS);
    expect(r.flow.getSnapshot().phase).toBeNull();
    expect(r.flow.getSnapshot().chip).toBe(CHIP_WORDS);
    expect(r.ducks).toEqual(["down", "up"]);
    r.progress("Still looking");
    expect(r.flow.getSnapshot().phase).toBeNull();
    r.finish({ kind: "missed", why: "Sign Claude in first." });
    await clock.advance(0);
    expect(r.flow.getSnapshot().chip).toBeNull();
    expect(r.flow.getSnapshot().phase).toEqual({ kind: "missed", words: "What's the weather in Bogotá?", why: "Sign Claude in first.", hint: undefined });
    expect(r.ducks).toEqual(["down", "up", "down"]);
    await clock.advance(RESULT_MS);
    expect(r.flow.getSnapshot().phase).toBeNull();
  });

  test("Siri pressed again stops it, and what it would have said is dropped", async () => {
    const r = agentRig("Book a table");
    r.flow.press();
    r.flow.release();
    await clock.advance(0);
    r.flow.press();
    expect(r.stopped).toEqual(["stop"]);
    r.finish({ kind: "answer", answer: "Booked." });
    await clock.advance(0);
    expect(r.flow.getSnapshot().phase?.kind).toBe("listening");
  });

  test("its question stays over the band's going, until it is answered", async () => {
    const r = agentRig("Close Toasti");
    const ask = { question: "Dashi wants to force “Toasti” to quit", about: "Unsaved work is lost.", buttons: [{ id: "no", words: "Not now" }] };
    r.flow.asking(ask);
    r.flow.press();
    expect(r.flow.getSnapshot().ask).toBe(ask);
    r.flow.asking(null);
    expect(r.flow.getSnapshot().ask).toBeNull();
  });
});

describe("what an agent asks on a TV", () => {
  const confirm = { agent: 1, who, summary: "force “Toasti” to quit", detail: "Unsaved work is lost.", action: "Force Quit" };

  test("a yes counts only when the person's own press chose it", async () => {
    let person = false;
    const asks = new TvAsks(async () => person);
    const first = asks.confirm(confirm);
    expect(asks.getSnapshot()).toEqual({
      question: "Dashi wants to force “Toasti” to quit",
      about: "Unsaved work is lost.",
      buttons: [
        { id: "no", words: "Not now" },
        { id: "go", words: "Force Quit" },
      ],
    });
    asks.answer(1);
    expect(await first).toBe(false);
    person = true;
    const second = asks.confirm(confirm);
    asks.answer(1);
    expect(await second).toBe(true);
    expect(asks.sheetUp()).toBe(false);
  });

  test("Not now is always a no, one question shows at a time, and an agent gone takes its questions with it", async () => {
    const asks = new TvAsks(async () => true);
    const site = asks.allowSite({ agent: 2, who, site: "example.com" });
    const quit = asks.confirm(confirm);
    expect(asks.getSnapshot()?.question).toBe("Dashi wants to use example.com");
    asks.answer(0);
    expect(await site).toBe("deny");
    expect(asks.getSnapshot()?.question).toBe("Dashi wants to force “Toasti” to quit");
    asks.dismiss(1);
    expect(await quit).toBe(false);
    await asks.whenNoSheet();
  });

  test("what a TV can't answer yet is a no, never made up", async () => {
    const asks = new TvAsks(async () => true);
    expect(await asks.question()).toEqual({ none: "declined" });
    const logins = [
      { key: "a", account: "me", site: "github.com", source: "vault" },
      { key: "b", account: "work", site: "github.com", source: "vault" },
    ];
    expect(await asks.signIn({ agent: 1, who, summary: "sign in to github.com", logins })).toEqual({ allow: "deny", login: null });
  });
});

describe("the agent's words on a TV", () => {
  const said = (text: string, notes: string[] = []): TvHears => {
    const hears = new TvHears((note) => notes.push(note));
    hears.say(text);
    return hears;
  };

  test("a line before the last is a note; the last is the answer", () => {
    const notes: string[] = [];
    const hears = said("Looking up the weather.\n\nIt's 18 degrees and cloudy in Bogotá.", notes);
    expect(notes).toEqual(["Looking up the weather."]);
    expect(answerOutcome({ say: "" }, hears)).toEqual({ kind: "answer", answer: "It's 18 degrees and cloudy in Bogotá." });
  });

  test("signed out and not installed say what to do; done with nothing said is Done", () => {
    const failed = (go: "launcher" | "agents" | undefined): SpokenAnswer => ({ say: "x", failed: go ? { go } : {} });
    expect(answerOutcome(failed("launcher"), said(""))).toMatchObject({ kind: "missed", why: "Sign Claude in first." });
    expect(answerOutcome(failed("agents"), said(""))).toMatchObject({ kind: "missed", why: "Claude Code isn’t on this TV." });
    expect(answerOutcome(failed(undefined), said(""))).toEqual({ kind: "missed", why: "x" });
    expect(answerOutcome({ say: "" }, said(""))).toEqual({ kind: "done", outcome: "Done" });
  });

  test("the machine panes' tools say they aren't on a TV", async () => {
    await expect(tvMachine().sound()).rejects.toThrow("isn’t on a TV yet");
  });
});
