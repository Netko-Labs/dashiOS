/** Dashi's voice on a TV: what the band says in each phase, an answer lit as it is said, and what stands over the band. */

import { expect, test } from "bun:test";
import { render } from "@mirinjs/metal";
import { TvVoice, type TvVoiceProps } from "../src/tv/index.ts";
import { bandLines, loudness, spokenWords } from "../src/tv/lib/voice-lines.ts";
import { fakeHost, layOut } from "./host.ts";
import { settle } from "./support/time.ts";

test("the band says what Dashi hears, then what came of it", () => {
  expect(bandLines({ kind: "listening", words: "", level: 0 })).toEqual({ main: "Listening…", below: "Let go when you’re done", spoken: false });
  expect(bandLines({ kind: "listening", words: " Dashi, play Cloud ", level: 0.5 }).main).toBe("Dashi, play Cloud");
  expect(bandLines({ kind: "working", words: "Dashi, play Cloud Ferry" }).above).toBe("“Dashi, play Cloud Ferry”");
  expect(bandLines({ kind: "done", words: "play Cloud Ferry", outcome: "Playing Cloud Ferry" }).main).toBe("Playing Cloud Ferry");
  expect(bandLines({ kind: "answer", words: "what's on", answer: "Two things.", said: 1 }).spoken).toBe(true);
  expect(bandLines({ kind: "agent", words: "", note: "Looking for a film" }).above).toBeUndefined();
  expect(bandLines({ kind: "missed" }).below).toBe("Hold Siri and try again");
});

test("an answer's words are lit as far as Dashi has said them", () => {
  expect(spokenWords("You have  two things", 2)).toEqual([
    { word: "You", lit: true },
    { word: "have", lit: true },
    { word: "two", lit: false },
    { word: "things", lit: false },
  ]);
  expect(spokenWords("", 3)).toEqual([]);
});

test("the room's loudness is kept between nothing and all", () => {
  expect(loudness(-1)).toBe(0);
  expect(loudness(0.4)).toBe(0.4);
  expect(loudness(3)).toBe(1);
  expect(loudness(Number.NaN)).toBe(0);
});

async function shown(props: Omit<TvVoiceProps, "size" | "textSize">) {
  const host = fakeHost();
  const root = render(<TvVoice size={{ width: 1920, height: 1080 }} textSize={1.15} {...props} />, host.transport);
  await settle();
  layOut(host, root.nodeId("tv-voice"), 1920, 1080);
  await settle();
  return {
    shows: (testID: string): boolean => root.nodeId(testID) !== undefined,
    says: (words: string): boolean => host.last().includes(JSON.stringify(words)),
  };
}

test("listening shows the microphone's loudness and the words so far", async () => {
  const { shows, says } = await shown({ phase: { kind: "listening", words: "Dashi, play Cloud…", level: 0.6 } });
  expect(shows("tv-voice-band-listening")).toBe(true);
  expect(shows("tv-voice-loudness")).toBe(true);
  expect(says("Dashi, play Cloud…")).toBe(true);
  expect(says("Let go when you’re done")).toBe(true);
});

test("an answer stands its card over the band, and an agent's question its answers with the ring on one", async () => {
  const answer = await shown({
    phase: { kind: "answer", words: "what's on today", answer: "Two things today.", said: 2 },
    card: { title: "Today", rows: [{ id: "a", when: "3:00 PM", what: "Dentist" }] },
  });
  expect(answer.shows("tv-voice-card")).toBe(true);
  expect(answer.shows("tv-voice-row-a")).toBe(true);
  expect(answer.shows("tv-voice-spoken")).toBe(true);
  expect(answer.says("Dentist")).toBe(true);

  const asking = await shown({
    phase: null,
    ask: {
      question: "Play “Arrival”?",
      about: "In Toasti",
      buttons: [
        { id: "no", words: "Not now" },
        { id: "yes", words: "Allow" },
      ],
      at: 1,
      onPress: () => {},
    },
    chip: "Dashi is working on it",
  });
  expect(asking.shows("tv-voice-ask")).toBe(true);
  expect(asking.shows("tv-choice-yes")).toBe(true);
  expect(asking.shows("tv-ring")).toBe(true);
  expect(asking.shows("tv-voice-chip")).toBe(true);
});

test("what couldn't be done says why and what to try; an answer only shown says why", () => {
  const missed = bandLines({ kind: "missed", words: "Book a table", why: "I can’t do that yet.", hint: "Try “open Library”" });
  expect(missed).toEqual({ above: "“Book a table”", main: "I can’t do that yet.", below: "Try “open Library”", spoken: false });
  const shownOnly = bandLines({ kind: "answer", words: "what time is it", answer: "It’s 9:41.", said: 3, note: "Dashi’s voice isn’t on this TV yet" });
  expect(shownOnly.below).toBe("Dashi’s voice isn’t on this TV yet");
});

test("over a film nothing is dimmed (D1732)", async () => {
  const film = await shown({ phase: { kind: "listening", words: "", level: 0 }, dim: false });
  expect(film.shows("tv-voice-dim")).toBe(false);
  const home = await shown({ phase: { kind: "listening", words: "", level: 0 } });
  expect(home.shows("tv-voice-dim")).toBe(true);
});
